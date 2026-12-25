import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  AtomicFilePublisher,
  DEV_MARKER,
  JOURNAL_FILENAME,
  MANIFEST_FILENAME,
  type PublishContent,
} from "../src/dev/publisher.ts";

async function withTemporaryDirectory(
  callback: (directory: string) => Promise<void>,
): Promise<void> {
  const directory = await fs.mkdtemp(path.join(os.tmpdir(), "astro-halo-"));
  try {
    await callback(directory);
  } finally {
    await fs.rm(directory, { force: true, recursive: true });
  }
}

test("publishes files without replacing the output directory", async () => {
  await withTemporaryDirectory(async (directory) => {
    const output = path.join(directory, "templates");
    const publisher = new AtomicFilePublisher(output);
    await publisher.initialize();
    const inode = (await fs.stat(output)).ino;

    const first = await publisher.publishSnapshot(
      "template",
      new Map<string, PublishContent>([
        ["index.html", `${DEV_MARKER}\nfirst`],
        ["post.html", `${DEV_MARKER}\npost`],
      ]),
    );

    assert.equal(first.written, 2);
    assert.equal((await fs.stat(output)).ino, inode);
    assert.equal(
      await fs.readFile(path.join(output, "index.html"), "utf8"),
      `${DEV_MARKER}\nfirst`,
    );

    const second = await publisher.publishSnapshot(
      "template",
      new Map([["index.html", `${DEV_MARKER}\nsecond`]]),
    );

    assert.equal(second.written, 1);
    assert.equal(second.deleted, 1);
    assert.equal((await fs.stat(output)).ino, inode);
    await assert.rejects(fs.access(path.join(output, "post.html")));
    assert.deepEqual(publisher.getManagedFiles("template"), ["index.html"]);
  });
});

test("patches one public file without touching the rest", async () => {
  await withTemporaryDirectory(async (directory) => {
    const output = path.join(directory, "templates");
    const publisher = new AtomicFilePublisher(output);
    await publisher.publishSnapshot(
      "public",
      new Map<string, PublishContent>([
        ["assets/large.bin", Buffer.alloc(1024, 1)],
        ["fragments/list.html", "first"],
      ]),
    );
    const largeFile = path.join(output, "assets/large.bin");
    const largeMtime = (await fs.stat(largeFile)).mtimeMs;

    const stats = await publisher.publishPatch(
      "public",
      new Map([["fragments/list.html", "second"]]),
    );

    assert.equal(stats.written, 1);
    assert.equal(stats.bytesWritten, Buffer.byteLength("second"));
    assert.equal((await fs.stat(largeFile)).mtimeMs, largeMtime);
    assert.equal(
      await fs.readFile(path.join(output, "fragments/list.html"), "utf8"),
      "second",
    );
  });
});

test("preserves unowned files and rejects managed path collisions", async () => {
  await withTemporaryDirectory(async (directory) => {
    const output = path.join(directory, "templates");
    await fs.mkdir(output, { recursive: true });
    await fs.writeFile(path.join(output, "hand-written.txt"), "keep");

    const publisher = new AtomicFilePublisher(output);
    await publisher.publishSnapshot(
      "public",
      new Map([["assets/logo.svg", "logo"]]),
    );
    await publisher.publishSnapshot("template", new Map());

    assert.equal(
      await fs.readFile(path.join(output, "hand-written.txt"), "utf8"),
      "keep",
    );
    await assert.rejects(
      publisher.publishSnapshot(
        "template",
        new Map([["assets/logo.svg", "conflict"]]),
      ),
      /conflicts with a managed public file/,
    );
    await assert.rejects(
      publisher.publishPatch("public", new Map([["../outside", "unsafe"]])),
      /Unsafe generated output path/,
    );
  });
});

test("recovers ownership from a journal and legacy development marker", async () => {
  await withTemporaryDirectory(async (directory) => {
    const output = path.join(directory, "templates");
    await fs.mkdir(output, { recursive: true });
    await fs.writeFile(
      path.join(output, "legacy.html"),
      `${DEV_MARKER}\nlegacy`,
    );

    const first = new AtomicFilePublisher(output);
    await first.initialize();
    assert.deepEqual(first.getManagedFiles("template"), ["legacy.html"]);
    await first.publishSnapshot("template", new Map());
    await assert.rejects(fs.access(path.join(output, "legacy.html")));

    const manifest = JSON.parse(
      await fs.readFile(path.join(output, MANIFEST_FILENAME), "utf8"),
    ) as { entries: Record<string, unknown>; version: number };
    manifest.entries["interrupted.html"] = {
      hash: "a".repeat(64),
      kind: "template",
    };
    await fs.writeFile(
      path.join(output, JOURNAL_FILENAME),
      `${JSON.stringify(manifest)}\n`,
    );
    await fs.writeFile(path.join(output, "interrupted.html"), "partial-next");

    const recovered = new AtomicFilePublisher(output);
    await recovered.initialize();
    assert.deepEqual(recovered.getManagedFiles("template"), [
      "interrupted.html",
    ]);
    await recovered.publishSnapshot("template", new Map());
    await assert.rejects(fs.access(path.join(output, "interrupted.html")));
  });
});

test("does not trust a journal hash when a crash happened before rename", async () => {
  await withTemporaryDirectory(async (directory) => {
    const output = path.join(directory, "templates");
    const expected = `${DEV_MARKER}\nexpected`;
    const expectedHash = createHash("sha256").update(expected).digest("hex");
    await fs.mkdir(output, { recursive: true });
    await fs.writeFile(path.join(output, "new.html"), "stale-or-partial");
    await fs.writeFile(
      path.join(output, JOURNAL_FILENAME),
      `${JSON.stringify({
        entries: {
          "new.html": { hash: expectedHash, kind: "template" },
        },
        version: 1,
      })}\n`,
    );

    const recovered = new AtomicFilePublisher(output);
    const stats = await recovered.publishSnapshot(
      "template",
      new Map([["new.html", expected]]),
    );

    assert.equal(stats.written, 1);
    assert.equal(
      await fs.readFile(path.join(output, "new.html"), "utf8"),
      expected,
    );
  });
});

test("keeps interrupted ownership recoverable when another kind publishes first", async () => {
  await withTemporaryDirectory(async (directory) => {
    const output = path.join(directory, "templates");
    const expected = `${DEV_MARKER}\nexpected`;
    const expectedHash = createHash("sha256").update(expected).digest("hex");
    await fs.mkdir(output, { recursive: true });
    await fs.writeFile(path.join(output, "new.html"), "stale-or-partial");
    await fs.writeFile(
      path.join(output, JOURNAL_FILENAME),
      `${JSON.stringify({
        entries: {
          "new.html": { hash: expectedHash, kind: "template" },
        },
        version: 1,
      })}\n`,
    );

    const firstRecovery = new AtomicFilePublisher(output);
    await firstRecovery.publishSnapshot(
      "public",
      new Map([["assets/logo.svg", "logo"]]),
    );

    const secondRecovery = new AtomicFilePublisher(output);
    const stats = await secondRecovery.publishSnapshot(
      "template",
      new Map([["new.html", expected]]),
    );
    assert.equal(stats.written, 1);
    assert.equal(
      await fs.readFile(path.join(output, "new.html"), "utf8"),
      expected,
    );
  });
});

for (const version of ["old", "new"]) {
  test(`recovers an overwritten file after an interrupted update to the ${version} version`, async () => {
    await withTemporaryDirectory(async (output) => {
      const files = (value: string) =>
        new Map([
          ["a.html", value],
          ["c.html", value],
        ]);
      const publisher = new AtomicFilePublisher(output);
      await publisher.publishSnapshot("template", files("old"));
      // The first rename succeeds before b.html fails.
      const conflict = path.join(output, "b.html");
      await fs.mkdir(conflict);
      await assert.rejects(
        publisher.publishSnapshot(
          "template",
          files("new").set("b.html", "new"),
        ),
      );
      await fs.rmdir(conflict);
      const recovered = new AtomicFilePublisher(output);
      await recovered.publishSnapshot("template", files(version));
      for (const [file, value] of files(version)) {
        assert.equal(await fs.readFile(path.join(output, file), "utf8"), value);
      }
      await assert.rejects(fs.access(path.join(output, JOURNAL_FILENAME)));
    });
  });
}

test("checks collisions before writing either group and transfers ownership on a complete update", async () => {
  await withTemporaryDirectory(async (output) => {
    const publisher = new AtomicFilePublisher(output);
    const file = path.join(output, "page.html");
    await publisher.publishSnapshot(
      "template",
      new Map([["page.html", "old"]]),
    );
    const publicFiles = {
      snapshot: true,
      files: new Map([
        ["a.html", "other"],
        ["page.html", "new"],
      ]),
    };
    await assert.rejects(
      publisher.publishBatch({
        public: publicFiles,
        template: {
          snapshot: true,
          files: new Map([["page.html", "conflicting"]]),
        },
      }),
      /conflicts/,
    );
    assert.equal(await fs.readFile(file, "utf8"), "old");
    await assert.rejects(fs.access(path.join(output, "a.html")));
    await publisher.publishBatch({
      public: publicFiles,
      template: { snapshot: true, files: new Map() },
    });
    assert.deepEqual(publisher.getManagedFiles("template"), []);
    assert.equal(await fs.readFile(file, "utf8"), "new");
  });
});
