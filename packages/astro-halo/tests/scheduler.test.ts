import assert from "node:assert/strict";
import test from "node:test";
import { GenerationBatch, GenerationScheduler } from "../src/dev/scheduler.ts";

function edit(file: string, kind: "publicFiles" | "pages"): GenerationBatch {
  const change = new GenerationBatch();
  change[kind].add(file);
  change.reasons.add(file);
  return change;
}

test("does not spin after a failed startup and retries the entire baseline on the next edit", async (t) => {
  const batches: GenerationBatch[] = [];
  const errors: unknown[] = [];
  const retry = Promise.withResolvers<GenerationBatch>();
  const scheduler = new GenerationScheduler(
    0,
    async (batch) => {
      batches.push(batch);
      if (batches.length === 1) throw new Error("render");
      retry.resolve(batch);
    },
    (error) => errors.push(error),
  );
  t.after(() => scheduler.close());
  await scheduler.start();
  assert.equal(errors.length, 1);
  assert.equal(batches.length, 1);
  scheduler.schedule(edit("index.astro", "pages"));
  const batch = await retry.promise;
  assert.ok(
    batch.reconcilePublic &&
      batch.refreshRoutes &&
      batch.pages.has("index.astro"),
  );
});

for (const failure of ["abort", "render"]) {
  test(
    `merges page and public changes on ${failure} without losing newer work`,
    { timeout: 2000 },
    async (t) => {
      const started = Promise.withResolvers<void>();
      const done = Promise.withResolvers<GenerationBatch>();
      const errors: unknown[] = [];
      let attempts = 0;
      const scheduler = new GenerationScheduler(
        0,
        async (batch, signal) => {
          if (++attempts === 1) {
            if (failure === "abort") {
              started.resolve();
              await new Promise<void>((resolve) =>
                signal.addEventListener("abort", () => resolve(), {
                  once: true,
                }),
              );
            }
            throw new Error("bad page");
          }
          done.resolve(batch);
        },
        (error) => {
          errors.push(error);
          started.resolve();
        },
      );
      t.after(() => scheduler.close());
      scheduler.schedule(edit("index.astro", "pages"));
      scheduler.schedule(edit("list.html", "publicFiles"));
      await started.promise;
      scheduler.schedule(edit("post.astro", "pages"));
      const retried = await done.promise;
      assert.deepEqual(retried.pages, new Set(["index.astro", "post.astro"]));
      assert.deepEqual(retried.publicFiles, new Set(["list.html"]));
      assert.equal(errors.length, failure === "abort" ? 0 : 1);
    },
  );
}
