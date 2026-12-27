import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import {
  affectedEntrypoints,
  type ModuleGraphNode,
} from "../src/dev/change-impact.ts";

function module(file: string | null): ModuleGraphNode {
  return { file, id: file, importers: new Set() };
}

test("finds transitive SSR importers that reach a fixed page", () => {
  const page = module(path.resolve("src/pages/index.astro"));
  const layout = module(path.resolve("src/layouts/Layout.astro"));
  const data = module(path.resolve("src/data/site.ts"));
  data.importers.add(layout);
  layout.importers.add(page);

  assert.equal(
    affectedEntrypoints(
      [data],
      new Set([path.resolve("src/pages/index.astro")]),
    ).size,
    1,
  );
});

test("does not classify a disconnected client module as a page dependency", () => {
  const client = module(path.resolve("src/client/theme.ts"));
  const component = module(path.resolve("src/components/Theme.tsx"));
  client.importers.add(component);

  assert.equal(
    affectedEntrypoints(
      [client],
      new Set([path.resolve("src/pages/index.astro")]),
    ).size,
    0,
  );
});

test("stops at stylesheet watchers but follows direct page dependencies", () => {
  const first = path.resolve("src/pages/index.astro");
  const second = path.resolve("src/pages/post.astro");
  const component = module(path.resolve("src/components/HomeSidebar.astro"));
  const style = module(path.resolve("src/styles/global.css"));
  component.importers.add(module(first));
  component.importers.add(style);
  style.importers.add(module(second));

  assert.deepEqual(
    affectedEntrypoints([component], new Set([first, second])),
    new Set([first]),
  );
});

test("handles cyclic module graphs", () => {
  const left = module(path.resolve("src/lib/left.ts"));
  const right = module(path.resolve("src/lib/right.ts"));
  left.importers.add(right);
  right.importers.add(left);

  assert.equal(
    affectedEntrypoints(
      [left],
      new Set([path.resolve("src/pages/index.astro")]),
    ).size,
    0,
  );
});

test("returns all affected pages through workspace and virtual modules", () => {
  const block = module(path.resolve("packages/lib/Block.astro"));
  const first = path.resolve("src/pages/index.astro");
  const second = path.resolve("src/pages/tag.astro");
  block.importers.add(module(first + "?astro"));
  block.importers.add(module(second));
  assert.deepEqual(
    affectedEntrypoints([block], new Set([first, second, "other"])),
    new Set([first, second]),
  );
});
