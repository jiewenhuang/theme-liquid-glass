import assert from "node:assert/strict";
import path from "node:path";
import test from "node:test";

import { promises as fs } from "node:fs";
import os from "node:os";
import { listenerOrigin } from "../src/dev/renderer.ts";
import { discoverRoutes, fixedPagePathname } from "../src/routes/discovery.ts";

test("maps fixed Astro page files to Halo template pathnames", () => {
  assert.equal(fixedPagePathname("index.astro"), "/");
  assert.equal(fixedPagePathname("post.astro"), "/post");
  assert.equal(fixedPagePathname(path.join("docs", "index.astro")), "/docs");
  assert.equal(
    fixedPagePathname(path.join("docs", "getting-started.mdx")),
    "/docs/getting-started",
  );
});

test("ignores dynamic, private and endpoint page files", () => {
  assert.equal(fixedPagePathname("[slug].astro"), null);
  assert.equal(fixedPagePathname(path.join("posts", "[...page].astro")), null);
  assert.equal(fixedPagePathname("_partial.astro"), null);
  assert.equal(fixedPagePathname(path.join("_private", "index.astro")), null);
  assert.equal(fixedPagePathname("api.ts"), null);
});

test("skips Astro status routes while discovering the corresponding Halo pages", async (t) => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "halo-pages-"));
  t.after(() => fs.rm(root, { recursive: true, force: true }));
  const pages = path.join(root, "src", "pages");
  await fs.mkdir(path.join(pages, "error"), { recursive: true });
  for (const page of ["404", "500", "error/404", "error/500", "index"])
    await fs.writeFile(path.join(pages, page + ".astro"), "");
  const warnings: string[] = [];
  const routes = await discoverRoutes(root, pages, [], (message) =>
    warnings.push(message),
  );
  assert.deepEqual(
    routes.map((route) => route.pathname),
    ["/", "/error/404", "/error/500"],
  );
  assert.equal(warnings.length, 2);
});

test("infers the listener port for automatic and IPv6 hosts", () => {
  assert.equal(
    listenerOrigin({ address: "::1", port: 4322, family: "IPv6" }, false),
    "http://[::1]:4322",
  );
  assert.equal(
    listenerOrigin({ address: "0.0.0.0", port: 8123, family: "IPv4" }, true),
    "https://localhost:8123",
  );
});
