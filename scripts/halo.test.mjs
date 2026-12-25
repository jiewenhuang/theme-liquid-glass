import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { readFileSync } from "node:fs";
import test from "node:test";
import { setTimeout as delay } from "node:timers/promises";
import { parse } from "yaml";

const { metadata, spec } = parse(readFileSync("theme.yaml", "utf8"));
const { services } = parse(readFileSync("docker-compose.yaml", "utf8"));
const image = services.halo.image;

function docker(...args) {
  return execFileSync("docker", args, {
    encoding: "utf8",
    stdio: "pipe",
    timeout: 120_000,
  }).trim();
}

// Halo starts controllers and updates template caches asynchronously.
async function eventually(check) {
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      return check();
    } catch (error) {
      if (attempt === 39) throw error;
      await delay(500);
    }
  }
}

test(
  "Install the production ZIP and render the theme on " + image,
  async (t) => {
    const base = "http://localhost:8090";
    // No published ports, volumes or connections to the developer's Halo.
    const id = docker(
      "run",
      "--rm",
      "-d",
      "--network",
      "none",
      "-e",
      "JVM_OPTS=-Xms128m -Xmx384m",
      image,
      "--halo.external-url=" + base + "/",
      "--halo.security.basic-auth.disabled=false",
    );
    t.after(() => docker("rm", "--force", id));
    const request = (route, ...args) =>
      docker(
        "exec",
        id,
        "curl",
        "-fsS",
        "--max-time",
        "15",
        ...args,
        base + route,
      );

    const setup = await eventually(() =>
      request("/system/setup", "-c", "/tmp/cookies"),
    );
    const token = setup.match(/name="_csrf" value="([^"]+)"/)?.[1];
    assert.ok(token, "Expected a fresh Halo setup form");
    const password = randomBytes(12).toString("hex") + "Az1!";
    request(
      "/system/setup",
      "-b",
      "/tmp/cookies",
      "-H",
      "Accept: text/html",
      "-d",
      "username=themecheck&email=test@example.org&siteTitle=Starter&language=zh-CN",
      "--data-urlencode",
      "externalUrl=" + base + "/",
      "--data-urlencode",
      "password=" + password,
      "--data-urlencode",
      "_csrf=" + token,
    );

    const api = (path, ...args) =>
      request(
        path,
        "-u",
        "themecheck:" + password,
        "-H",
        "Accept: application/json",
        ...args,
      );
    const json = (path, method, body) =>
      api(
        path,
        "-X",
        method,
        "-H",
        "Content-Type: application/json",
        "-d",
        JSON.stringify(body),
      );
    const consoleApi = "/apis/api.console.halo.run/v1alpha1/";
    const config = "/api/v1alpha1/configmaps/system";
    await eventually(() => JSON.parse(api(config)));
    docker(
      "cp",
      "dist/" + metadata.name + "-" + spec.version + ".zip",
      id + ":/tmp/theme.zip",
    );
    api(
      consoleApi + "themes/install",
      "-F",
      "file=@/tmp/theme.zip;type=application/zip",
    );
    api(consoleApi + "themes/" + metadata.name + "/activation", "-X", "PUT");

    function page(route) {
      const html = request(route, "-H", "Accept: text/html");
      // A template error can truncate an already-started HTTP 200 response.
      assert.ok(
        html.includes('class="page-shell"') && html.endsWith("</html>"),
        route,
      );
      assert.doesNotMatch(
        html,
        /<th:| th:\w+=|\?\?[\w.-]+\?\?|\/@vite\/client/,
      );
      return html;
    }

    const home = await eventually(() => page("/"));
    assert.doesNotMatch(home, /data-resource-name=|class="brand-logo /);
    assert.match(home, /切换到深色模式/);
    const only = page("/archives/hello-halo");
    assert.doesNotMatch(only, /class="post-navigation"/);
    assert.match(only, /data-resource-kind="Post"/);
    assert.match(only, /class="halo-content"/);
    const urls = new Set(
      Array.from(
        only.matchAll(
          /(?:component-url|renderer-url|href)="(\/themes\/[^"]+)"/g,
        ),
        (m) => m[1],
      ),
    );
    assert.ok(urls.size > 0);
    for (const url of urls) assert.ok(request(url).length, url);
    const about = page("/about");
    assert.match(about, /data-resource-kind="SinglePage"/);
    assert.match(about, /class="halo-content"/);
    assert.match(page("/tags/halo?language=en-US"), /<span>1 post<\/span>/);
    assert.match(page("/categories/default"), /data-resource-kind="Category"/);
    assert.match(page("/tags/halo"), /data-resource-kind="Tag"/);
    assert.match(page("/categories?language=en"), /<h1>Categories<\/h1>/);
    assert.match(
      page("/archives?language=en"),
      /<title>Archives - Starter<\/title>/,
    );
    assert.match(page("/tags?language=fr"), /<h1>标签<\/h1>/);

    const system = JSON.parse(api(config));
    const basic = JSON.parse(system.data.basic);
    basic.logo = "/light.svg";
    system.data.basic = JSON.stringify(basic);
    system.data.post = JSON.stringify({ postPageSize: 1 });
    json(config, "PUT", system);
    await eventually(() =>
      assert.match(page("/"), /brand-logo--dark" src="\/light.svg"/),
    );
    const updated = JSON.parse(api(config));
    updated.data.basic = JSON.stringify({ ...basic, darkLogo: "/dark.svg" });
    json(config, "PUT", updated);
    await eventually(() =>
      assert.match(page("/"), /brand-logo--dark" src="\/dark.svg"/),
    );

    json("/apis/content.halo.run/v1alpha1/categories", "POST", {
      apiVersion: "content.halo.run/v1alpha1",
      kind: "Category",
      metadata: { name: "unused" },
      spec: {
        displayName: "Empty",
        slug: "unused",
        priority: 0,
        children: [],
        hideFromList: false,
        preventParentPostCascadeQuery: false,
      },
    });
    await eventually(() =>
      assert.match(page("/categories/unused?language=en"), /No posts yet\./),
    );

    const posts = consoleApi + "posts";
    for (const slug of ["middle", "newest"]) {
      const html = "<p>Sample content</p>";
      const post = JSON.parse(
        json(posts, "POST", {
          post: {
            apiVersion: "content.halo.run/v1alpha1",
            kind: "Post",
            metadata: { generateName: "post-", name: "" },
            spec: {
              title: slug,
              slug,
              allowComment: true,
              visible: "PUBLIC",
              deleted: false,
              pinned: false,
              priority: 0,
              publish: false,
              excerpt: { autoGenerate: true },
            },
          },
          content: { raw: html, content: html, rawType: "HTML" },
        }),
      );
      api(
        posts + "/" + post.metadata.name + "/publish?async=false",
        "-X",
        "PUT",
      );
    }

    await eventually(() => {
      const middle = page("/archives/middle?language=en");
      assert.match(middle, /rel="prev" href="\/archives\/hello-halo"/);
      assert.match(middle, /rel="next" href="\/archives\/newest"/);
      assert.match(middle, />Previous post</);
      assert.match(middle, />Log in</);
      const feed = page("/page/2?language=en");
      assert.match(feed, />Newer</);
      assert.match(feed, />Older</);
    });
  },
);
