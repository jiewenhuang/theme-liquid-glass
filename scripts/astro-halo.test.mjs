import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdtempSync,
  mkdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import os from "node:os";
import path from "node:path";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { unzipSync } from "fflate";
import { parse } from "yaml";

function assertPostTemplate(html) {
  assert.match(html, /data-resource-name=\$\{_resourceReference\?\.name\}/);
  assert.match(
    html,
    /class="halo-content" th:utext="\$\{post\.content\.content\}"/,
  );
}

function assertPageLayout(html) {
  assert.match(html, /<html\b[^>]*th:fragment="html\(head, content\)"/);
  assert.match(html, /<head>[\s\S]*th:replace="\$\{head\}"[\s\S]*<\/head>/);
  assert.match(html, /<main\b[\s\S]*th:replace="\$\{content\}"[\s\S]*<\/main>/);
  assert.match(html, /<halo:footer\s*\/>/);
}

// Keep builds, file watcher events and intentional failures out of the
// developer's live Halo mount. Use only the already-installed dependency set.
test("Astro 7 dev recovery, incremental updates and production isolation", async (t) => {
  const root = mkdtempSync(path.join(os.tmpdir(), "astro-halo-test-"));
  const resolve = (file) => path.join(root, file);
  const read = (file) => readFileSync(resolve(file), "utf8");
  const write = (file, content) => writeFileSync(resolve(file), content);
  const env = {
    ...process.env,
    ASTRO_PUBLIC_ORIGIN: "",
    ASTRO_TELEMETRY_DISABLED: "1",
  };
  const run = (command, ...args) =>
    execFileSync(command, args, {
      cwd: root,
      env,
      encoding: "utf8",
      stdio: "pipe",
      timeout: 60_000,
    });
  const astro = (...args) =>
    run(process.execPath, "node_modules/astro/bin/astro.mjs", ...args);
  const pnpm = (...args) => run(process.env.npm_execpath ?? "pnpm", ...args);
  const logs = () => read(".astro/dev.log");
  let running = false;
  t.after(() => {
    try {
      if (running) astro("dev", "stop");
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
  async function waitUntil(predicate) {
    for (let i = 0; i < 200; i++) {
      if (predicate()) return;
      await delay(60);
    }
    assert.fail(`Timed out waiting for ${predicate}\n${logs().slice(-2400)}`);
  }
  for (const file of [
    "src",
    "public",
    "i18n",
    "packages/astro-halo",
    "scripts/package.mjs",
    "package.json",
    "pnpm-lock.yaml",
    "pnpm-workspace.yaml",
    "tsconfig.json",
    "LICENSE",
    "README.md",
    "screenshot.png",
    "theme.yaml",
    "settings.yaml",
    "astro.config.mjs",
  ]) {
    cpSync(file, resolve(file), {
      recursive: true,
      filter: (src) => path.basename(src) !== "node_modules",
    });
  }
  pnpm("install", "--frozen-lockfile", "--offline", "--ignore-scripts");
  const probe = "src/pages/probe.astro";
  const source = "src/pages/index.astro";
  const index = "templates/index.html";
  const post = "templates/post.html";
  const fragment = "public/fragments/post-list.html";
  const copy = "templates/fragments/post-list.html";
  const original = read(fragment);
  const home = read(source);
  write(probe, '---\nthrow new Error("broken startup");\n---\n<p>Broken</p>');
  astro("dev", "--port", "45456", "--background");
  running = true;
  await waitUntil(() => logs().includes("Initial templates are not ready"));
  write(probe, "<p>Recovered</p>");
  await waitUntil(
    () =>
      existsSync(resolve(index)) &&
      existsSync(resolve(copy)) &&
      logs().includes("Updated Halo templates"),
  );
  assert.equal(read(copy), original);
  assertPostTemplate(read(post));
  assertPageLayout(read("templates/layout.html"));
  const client = read(index).match(/https?:\/\/[^" ]+\/@vite\/client/)?.[0];
  assert.ok(client);
  assert.ok(Number(new URL(client).port) >= 45456);
  assert.equal((await fetch(client)).status, 200);
  assert.doesNotMatch(read(index), /server-render-time=/);

  const mtime = statSync(resolve(post)).mtimeMs;
  write(
    source,
    home.replace("<Layout>", '<Layout pageTitle="single-page-change">'),
  );
  await waitUntil(
    () =>
      read(index).includes("single-page-change") &&
      logs().includes("1 rendered, templates 1 written"),
  );
  assert.equal(statSync(resolve(post)).mtimeMs, mtime);

  write(fragment, "<th :block></th>");
  write(source, home.replace("<Layout>", '<Layout pageTitle="mixed-batch">'));
  await waitUntil(() => logs().includes("Broken dialect tag"));
  assert.equal(read(copy), original);
  write(fragment, original);
  await waitUntil(() => read(index).includes("mixed-batch"));

  // Also exercise the other failure direction. Repair the page only.
  write(probe, '---\nthrow new Error("broken update");\n---\n<p>Broken</p>');
  const updated = original + "<!-- latest -->";
  const previousLogLength = logs().length;
  write(fragment, updated);
  await waitUntil(() =>
    logs()
      .slice(previousLogLength)
      .includes("Failed to render src/pages/probe.astro"),
  );
  assert.equal(read(copy), original);
  write(probe, "<p>Recovered again</p>");
  await waitUntil(() => read(copy).includes("latest"));
  const block = "packages/astro-halo/src/components/block.astro";
  const code = read(block);
  write(
    block,
    code.replace(
      "attributes: Astro.props",
      'attributes: {...Astro.props, "data-fixture": "workspace"}',
    ),
  );
  await waitUntil(() => read(index).includes("data-fixture"));
  write(block, code);
  await waitUntil(() => !read(index).includes("data-fixture"));

  mkdirSync(resolve("src/pages/error"), { recursive: true });
  write("src/pages/error/404.astro", "<p>Halo 404</p>");
  write("src/pages/404.astro", "<p>Not found</p>");
  rmSync(resolve(probe));
  await waitUntil(
    () =>
      logs().includes("Skipping Astro error page") &&
      !existsSync(resolve("templates/probe.html")),
  );
  await waitUntil(() => existsSync(resolve("templates/error/404.html")));
  assert.match(read("templates/error/404.html"), /Halo 404/);
  assert.ok(existsSync(resolve(post)));
  rmSync(resolve(fragment));
  await waitUntil(() => logs().includes("Missing Halo template"));
  assert.equal(read(copy), updated);
  assert.throws(() => astro("build"), /Missing Halo template/);
  // This class exists only in a Thymeleaf fragment, outside src/.
  const fragmentWithClass = original + '<div class="p-[313px]"></div>\n';
  write(fragment, fragmentWithClass);
  await waitUntil(() => read(copy) === fragmentWithClass);

  assert.throws(
    () => astro("build", "--outDir", "./templates"),
    /non-overlapping directories/,
  );
  write("i18n/local-notes.txt", "not a message bundle");
  const { metadata, spec } = parse(read("theme.yaml"));
  env.HALO_RELEASE_TAG = `v${spec.version}`;
  pnpm("run", "package");
  const archive = resolve(`dist/${metadata.name}-${spec.version}.zip`);
  const before = readFileSync(archive);
  const contents = unzipSync(before);
  assert.ok(contents["theme.yaml"] && contents[index] && contents[copy]);
  assertPageLayout(Buffer.from(contents["templates/layout.html"]).toString());
  assert.deepEqual(
    Buffer.from(contents["screenshot.png"]),
    readFileSync(resolve("screenshot.png")),
  );
  assert.equal(
    Buffer.from(contents["theme.yaml"]).toString(),
    read("theme.yaml"),
  );
  assert.equal(Buffer.from(contents["LICENSE"]).toString(), read("LICENSE"));
  assert.equal(spec.repo, `${spec.homepage}.git`);
  const readme = Buffer.from(contents["README.md"]).toString();
  assert.match(readme, /## 安装与升级/);
  assert.ok(
    readme.includes(
      `${spec.homepage}/raw/${env.HALO_RELEASE_TAG}/docs/images/cover.webp`,
    ),
  );
  assert.doesNotMatch(readme, /(?:\]\(|src=")(?:docs\/|src\/|CHANGELOG\.md)/);
  const single = Buffer.from(contents["templates/page.html"]).toString();
  assert.match(
    single,
    /class="story-comments"[^>]*th:if="\$\{haloCommentEnabled\}"[\s\S]*?<halo:comment group="content.halo.run" kind="SinglePage"/,
  );
  assert.equal(
    Buffer.from(
      contents["templates/assets/liquid-glass-LICENSE.txt"],
    ).toString(),
    read("src/components/liquid-glass/LICENSE"),
  );
  assert.equal(
    Buffer.from(contents["settings.yaml"]).toString(),
    read("settings.yaml"),
  );
  assert.equal(parse(read("settings.yaml")).metadata.name, spec.settingName);
  const styles = Object.entries(contents)
    .filter(([file]) => file.endsWith(".css"))
    .map(([, bytes]) => Buffer.from(bytes).toString())
    .join("");
  assert.match(styles, /\.lg\\:grid/);
  assert.match(styles, /padding:\s*313px/);
  // The glass component registers "components" before Tailwind's reset at runtime.
  assert.match(
    styles,
    /@layer base\b[\s\S]*@layer richtext\b[\s\S]*--halo-content-table-cell-padding/,
  );
  assert.match(styles, /\.halo-table-wrapper/);
  assert.match(styles, /taskList/);
  assertPostTemplate(Buffer.from(contents[post]).toString());
  const messageKeys = new Set();
  for (const [file, bytes] of Object.entries(contents)) {
    assert.match(
      file,
      /^(?:LICENSE$|README\.md$|screenshot\.png$|(?:theme|settings)\.yaml$|templates\/|i18n\/[\w-]+\.properties$)/,
    );
    assert.doesNotMatch(file, /\.astro-halo-/);
    if (file.endsWith(".html")) {
      const html = Buffer.from(bytes).toString();
      for (const [, key] of html.matchAll(/#\{([\w.-]+)[(}]/g)) {
        messageKeys.add(key);
      }
      assert.doesNotMatch(html, /generated by astro-halo dev|\/@vite\/client/);
    }
  }
  for (const locale of ["default", "zh_CN", "en"]) {
    const file = `i18n/${locale}.properties`;
    assert.equal(Buffer.from(contents[file]).toString(), read(file));
    const keys = new Set(
      Array.from(read(file).matchAll(/^([\w.-]+)=.+$/gm), (m) => m[1]),
    );
    for (const key of messageKeys)
      assert.ok(keys.has(key), `${file} lacks ${key}`);
  }
  const repackage = () =>
    run(process.execPath, "--experimental-strip-types", "scripts/package.mjs");
  env.HALO_RELEASE_TAG = `v${spec.version}-mismatch`;
  assert.throws(repackage, /does not match theme.yaml spec.version/);
  assert.deepEqual(readFileSync(archive), before);
  delete env.HALO_RELEASE_TAG;
  write("i18n/default.properties", "");
  assert.throws(repackage, /Missing or empty i18n\/default.properties/);
  write(source, home);
  await waitUntil(() => !read(index).includes("mixed-batch"));
  assert.match(read(index), /\/@vite\/client/);
  assert.deepEqual(readFileSync(archive), before);
  assert.match(read("dist/templates/index.html"), /mixed-batch/);
});
