import assert from "node:assert/strict";
import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";

import {
  fragmentReferences,
  validateFragments,
} from "../src/build/fragments.ts";
import { validateHtml, validateBuildOutput } from "../src/build/validator.ts";
import {
  DEV_MARKER,
  JOURNAL_FILENAME,
  MANIFEST_FILENAME,
} from "../src/dev/publisher.ts";

test("checks local insert and replace targets, even with dynamic selector arguments", () => {
  const refs = fragmentReferences(
    "page.html",
    `
    <th:block th:insert="~{fragments/post-list}"></th:block>
    <div th:replace="~{/fragments/nav.html :: nav(\${posts})}"></div>
    <section data-th-insert="modules/pager :: links"></section>
    <template><div th:replace="~{'fragments/body'}"></div></template>
  `,
  );
  assert.deepEqual(
    refs,
    new Set([
      "fragments/post-list.html",
      "fragments/nav.html",
      "modules/pager.html",
      "fragments/body.html",
    ]),
  );
  assert.throws(
    () => validateFragments(new Map([["page.html", refs]])),
    /post-list.html.*page.html/,
  );
  assert.throws(
    () =>
      fragmentReferences("page.html", '<div th:insert="~{../other}"></div>'),
    /Invalid local template/,
  );
});

test("skips expressions, local selectors, plugin paths and non-markup examples", () => {
  const refs = fragmentReferences(
    "page.html",
    `
    <div th:insert="~{::local}"></div>
    <div th:replace="~{this :: body}"></div>
    <div th:replace="~{\${path} :: row}"></div>
    <div th:replace="~{plugin:external :: row}"></div>
    <div th:replace="\${flag} ? ~{left} : ~{right}"></div>
    <script>const html = '<div th:insert="~{missing}">';</script>
    <!-- <span th:replace="~{missing}"></span> -->
  `,
  );
  assert.equal(refs.size, 0);
});

test("build validation checks the final directory and identifies both ends of a missing reference", async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), "halo-validation-"));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  await fs.writeFile(
    path.join(dir, "index.html"),
    '<th:block th:replace="~{fragments/posts}" />',
  );
  await assert.rejects(
    validateBuildOutput(dir),
    /fragments\/posts.html.*index.html/,
  );
  await fs.mkdir(path.join(dir, "fragments"));
  await fs.writeFile(
    path.join(dir, "fragments/posts.html"),
    "<div>posts</div>",
  );
  await validateBuildOutput(dir);
  for (const state of [
    MANIFEST_FILENAME,
    JOURNAL_FILENAME,
    ".index.html.astro-halo-tmp-12",
  ]) {
    const file = path.join(dir, state);
    await fs.writeFile(file, "{}");
    await assert.rejects(validateBuildOutput(dir), /development state/);
    await fs.unlink(file);
  }
});

test("rejects development-only URLs and markers but permits regular Halo links", () => {
  for (const text of [
    DEV_MARKER,
    "/@vite/client",
    "http://localhost:4555/src/file.ts",
    "http://[::1]:44321/node_modules/react",
    "https://proxy.test/styles",
  ]) {
    assert.throws(
      () =>
        validateHtml("x.html", text, { publicOrigin: "https://proxy.test" }),
      /Production template/,
    );
  }
  validateHtml("x.html", '<a href="/about">About</a>', {});
});
