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
      "username=themecheck&email=test@example.org&siteTitle=Liquid%20Glass&language=zh-CN",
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
    const theme = consoleApi + "themes/" + metadata.name;
    const upload = (path) =>
      api(path, "-F", "file=@/tmp/theme.zip;type=application/zip");
    const install = () => {
      upload(consoleApi + "themes/install");
      api(theme + "/activation", "-X", "PUT");
    };
    install();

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
      // The transition captures main and footer together. Swup replaces only main.
      assert.equal(html.match(/<main id="swup"/g)?.length, 1, route);
      assert.match(
        html,
        /<header class="mast"[\s\S]*<\/header><div class="page-flow"><main id="swup"[\s\S]*<\/main><footer class="credits"[\s\S]*?<\/footer><\/div>/,
        route,
      );
      return html;
    }

    const screenshot = `/themes/${metadata.name}/screenshot.png`;
    function verifyLayout() {
      const { status } = JSON.parse(
        api("/apis/theme.halo.run/v1alpha1/themes/" + metadata.name),
      );
      assert.equal(status.pageLayout?.state, "SUPPORTED");
      assert.equal(status.screenshot, screenshot);
    }

    const home = await eventually(() => page("/"));
    await t.test(
      "Halo recognizes the page layout and serves its preview",
      async () => {
        await eventually(verifyLayout);
        const expected = readFileSync("screenshot.png");
        const bytes = execFileSync(
          "docker",
          ["exec", id, "curl", "-fsS", "--max-time", "15", base + screenshot],
          { maxBuffer: expected.length + 1024 },
        );
        assert.ok(bytes.equals(expected), "Halo must serve the packaged PNG");
      },
    );
    assert.doesNotMatch(home, /data-resource-name=/);
    assert.doesNotMatch(home, /home-sidebar/);
    assert.doesNotMatch(home, /href="\/(?:moments|photos|links)"/);
    assert.match(home, /data-search[^>]+aria-controls="site-search"/);
    assert.match(
      home,
      /<dialog id="site-search"[^>]*data-placeholder="搜索内容、分类和标签"/,
    );
    assert.match(
      page("/?language=en"),
      /data-placeholder="Search content, categories and tags"/,
    );
    assert.match(home, /data-intro="minimal"/);
    assert.match(home, /data-list="horizontal" data-cover="right"/);
    assert.doesNotMatch(
      home,
      /class="post-row featured"|class="portrait"|href="\/uc"/,
    );
    assert.match(home, /href="\/login"/);
    assert.match(home, /class="actions frost"[^>]*aria-label="站点操作"/);
    assert.match(
      home,
      /class="filter-list"><a href="\/" aria-current="page">全部分类<\/a>/,
    );
    assert.match(page("/?language=en"), />All categories<\/a>/);

    assert.match(home, /class="post-date"/);
    assert.match(home, /class="post-meta"[\s\S]*href="\/categories\/default"/);
    assert.match(home, /data-lens="true"/);
    assert.doesNotMatch(home, /data-accent="/);
    assert.match(home, /class="credits" id="footer"/);
    assert.match(home, /class="credit-inner frost"/);
    assert.match(home, /class="credit-note">Powered by Halo</);
    assert.doesNotMatch(home, /class="credit-records"/);
    assert.match(home, /class="footer-tools" data-label="页脚操作"/);
    const backToTop = home.match(/<a [^>]*href="#top"[^>]*>/)?.[0];
    assert.ok(backToTop);
    assert.doesNotMatch(backToTop, /data-no-swup/);
    assert.doesNotMatch(home, /class="pagination"/);
    const themeConfig = theme + "/json-config";
    const wallpapers = (html) => {
      const layer = html.match(
        /<div class="wallpaper"[^>]*>([\s\S]*?)<\/div>/,
      )?.[1];
      assert.ok(layer);
      return Array.from(
        layer.matchAll(/<img class="([^"]+)"[^>]*src="([^"]+)"/g),
        (m) => [m[1], m[2]],
      );
    };
    const asset = (name) =>
      `/themes/${metadata.name}/assets/${name}?v=${spec.version}`;
    assert.ok(home.includes(`href="${asset("prism.svg")}"`), "favicon");
    assert.ok(home.includes(`src="${asset("prism.svg")}"`), "default logo");
    assert.deepEqual(wallpapers(home), [
      ["day", asset("iris.webp")],
      ["night", asset("iris-dark.webp")],
    ]);
    await t.test(
      "Preserve a custom menu and include categories in the empty menu fallback",
      async () => {
        const primary = (html) =>
          html.match(/<nav class="primary[^>]*>[\s\S]*?<\/nav>/)?.[0];
        assert.match(primary(home), /href="\/categories\/default"/);
        assert.doesNotMatch(primary(home), /href="\/categories"/);
        // Halo 2.26+ associates items with their parent via spec.menuName.
        const menuItems = "/api/v1alpha1/menuitems";
        for (const item of JSON.parse(api(menuItems)).items) {
          api(menuItems + "/" + item.metadata.name, "-X", "DELETE");
        }
        await eventually(() => {
          assert.match(primary(page("/")), /href="\/categories">分类<\/a>/);
          assert.match(
            primary(page("/?language=en")),
            /href="\/categories">Categories<\/a>/,
          );
        });
      },
    );
    const assertVeil = (html, blur, opacity) => {
      const style = html.match(
        /<div class="wallpaper"[^>]*style="([^"]+)"/,
      )?.[1];
      const filter = blur === 0 ? "none" : `blur(${blur}px)`;
      assert.equal(
        style,
        `--wall-filter:${filter};--wall-radius:${blur}px;--wall-veil:${opacity}%`,
      );
    };
    assertVeil(home, 6, 15);
    assert.doesNotMatch(home, /data-wall-exposed=/);
    const day = "/upload/day.webp";
    const night = "/upload/night.webp";
    for (const appearance of [
      { wallpaper: day },
      { wallpaper: "", wallpaperDark: night },
      { wallpaper: day, wallpaperDark: day },
    ]) {
      json(themeConfig, "PUT", { appearance });
      await eventually(() => {
        assert.deepEqual(wallpapers(page("/")), [
          ["custom", appearance.wallpaper || appearance.wallpaperDark],
        ]);
      });
    }
    const pair = {
      wallpaper: day,
      wallpaperDark: night,
      accent: "#0a6891",
      accentDark: "#d28050",
    };
    for (const [settings, blur, opacity] of [
      [{ wallpaperBlur: 0, veilOpacity: 0 }, 0, 0],
      [{ wallpaperBlur: "24", veilOpacity: "100" }, 24, 100],
      [{ wallpaperBlur: 9, veilOpacity: "0" }, 9, 0],
      [{ wallpaperBlur: "0", veilOpacity: 35 }, 0, 35],
      [{ wallpaperBlur: "5;display:none", veilOpacity: 101 }, 6, 15],
      [{ veil: "none" }, 6, 0],
      [{ veil: "soft" }, 6, 68],
      [{ veil: "strong", veilOpacity: 15 }, 6, 15],
    ]) {
      json(themeConfig, "PUT", { appearance: { ...pair, ...settings } });
      await eventually(() => {
        const html = page("/");
        assertVeil(html, blur, opacity);
        assert.equal(html.includes('data-wall-exposed="true"'), opacity < 60);
      });
    }
    json(themeConfig, "PUT", {
      appearance: { ...pair, accentMode: "separate" },
    });
    await eventually(() => {
      const html = page("/");
      assert.deepEqual(wallpapers(html), [
        ["day custom", day],
        ["night custom", night],
      ]);
      assert.match(html, /data-accent="#0a6891"/);
      assert.match(html, /data-accent-dark="#d28050"/);
    });
    json(themeConfig, "PUT", {
      appearance: {
        ...pair,
        accentMode: "separate",
        accentDark: "#111111;display:none",
      },
    });
    await eventually(() => {
      const html = page("/");
      assert.match(html, /data-accent="#0a6891"/);
      assert.doesNotMatch(html, /data-accent-dark=|#111111;display:none/);
    });
    json(themeConfig, "PUT", { appearance: { ...pair, accentMode: "auto" } });
    await eventually(() =>
      assert.doesNotMatch(page("/"), /data-accent(?:-dark)?="/),
    );
    const setLayout = (home) => json(themeConfig, "PUT", { layout: { home } });
    setLayout("double");
    const wideHome = await eventually(() => {
      const html = page("/");
      assert.match(html, /<aside class="home-sidebar [^"]*lg:grid/);
      return html;
    });
    const sidebar = wideHome.match(/<aside\b[\s\S]*?<\/aside>/)?.[0];
    assert.match(sidebar, /href="\/categories\/default"/);
    assert.match(sidebar, /href="\/tags\/halo"/);
    assert.match(wideHome, /href="\/archives\/hello-halo"/);
    assert.equal(sidebar.match(/class="sidebar-card/g)?.length, 5);
    const { forms } = parse(readFileSync("settings.yaml", "utf8")).spec;
    const widgets = forms.find(({ group }) => group === "sidebar")
      .formSchema[0];
    assert.equal(widgets.sortable, true);
    const modules = widgets.options.map((o) => o.value).reverse();
    assert.equal(modules.length, 10);
    json(themeConfig, "PUT", {
      layout: { home: "double", list: "vertical", intro: "immersive" },
      sidebar: { modules, announcement: "<b>Notice</b>", html: "<b>HTML</b>" },
      profile: {
        links: [
          { label: "Unsafe link", url: "javascript:void(0)" },
          { label: "Example", url: "https://example.org/" },
          { label: "Code", url: "https://github.com/", icon: "github" },
        ],
      },
      footer: {
        style: "card",
        note: "<b>Text</b>",
        icpNumber: "  测ICP备00000000号-1  ",
        icpUrl: "javascript:void(0)",
        policeNumber: "测公网安备 00000000000001 号",
        policeIcon: "/upload/record.png",
        rss: false,
        backToTop: false,
      },
      appearance: { lens: false, accentMode: "custom", accent: "#229955" },
    });
    await eventually(() => {
      const html = page("/");
      assert.match(html, /data-intro="immersive"/);
      assert.match(html, /data-list="vertical"/);
      assert.match(html, /data-lens="false"/);
      assert.match(html, /data-accent="#229955"/);
      assert.doesNotMatch(html, /Unsafe link|<b>Notice<\/b>/);
      const footer = html.match(
        /<footer class="credits"[\s\S]*?<\/footer>/,
      )?.[0];
      assert.match(footer, /&lt;b&gt;Text&lt;\/b&gt;/);
      assert.doesNotMatch(footer, /footer-tools|javascript:/);
      assert.match(
        footer,
        /href="https:\/\/beian\.miit\.gov\.cn\/"[^>]*>测ICP备00000000号-1</,
      );
      assert.ok(
        footer.includes(
          'href="https://beian.mps.gov.cn/#/query/webSearch?code=00000000000001"',
        ),
      );
      assert.match(
        footer,
        /src="\/upload\/record.png"[^>]*>\s*<span>测公网安备 00000000000001 号<\/span>/,
      );
      assert.doesNotMatch(footer, /href="(?:#top|\/rss.xml)"/);
      assert.match(footer, /aria-label="Example"[\s\S]*aria-label="Code"/);
      assert.equal(footer.match(/<svg /g)?.length, 2);
      const aside = html.match(/<aside\b[\s\S]*?<\/aside>/)?.[0];
      assert.equal(aside.match(/class="sidebar-card/g)?.length, 10);
      assert.match(
        aside,
        /<iframe sandbox=""[^>]*srcdoc="&lt;b&gt;HTML&lt;\/b&gt;"[\s\S]*&lt;b&gt;Notice&lt;\/b&gt;[\s\S]*sidebar-card author/,
      );
    });
    json(themeConfig, "PUT", {
      layout: { home: "double", intro: "content", list: "compact" },
      sidebar: { modules: [] },
      appearance: { accentMode: "custom", accent: "#000000;display:none" },
      footer: {
        style: "simple",
        icpNumber: "测ICP备00000000号-2",
        icpUrl: "https://example.org/icp",
        policeNumber: "测公网安备 00000000000002 号",
        policeUrl: "https://example.org/police?code=2",
      },
    });
    await eventually(() => {
      const html = page("/");
      assert.match(html, /data-list="compact"/);
      assert.doesNotMatch(html, /data-accent="|#000000;display:none/);
      assert.match(html, /class="copyright"/);
      assert.match(
        html,
        /href="https:\/\/example\.org\/icp"[^>]*>测ICP备00000000号-2</,
      );
      assert.match(html, /href="https:\/\/example\.org\/police\?code=2"/);
      assert.doesNotMatch(html, /record\.png/);
      assert.doesNotMatch(html, /class="credit-(?:links|note|inner frost)"/);
      assert.doesNotMatch(html, /<aside|class="intro"|class="cover"/);
    });
    json(themeConfig, "PUT", {
      footer: { icpNumber: "测ICP备00000000号-3", policeNumber: "   " },
    });
    await eventually(() => {
      const html = page("/categories");
      assert.match(html, /测ICP备00000000号-3/);
      assert.doesNotMatch(html, /beian\.mps\.gov\.cn/);
    });
    setLayout("double");
    const only = page("/archives/hello-halo");
    assert.doesNotMatch(only, /home-sidebar/);
    assert.match(only, /data-resource-kind="Post"/);
    assert.match(only, /class="halo-content"/);
    assert.match(only, /class="page-content reading"/);
    assert.doesNotMatch(only, /class="story-near"/);
    const urls = new Set(
      Array.from(
        only.matchAll(
          /(?:component-url|renderer-url|href|src)="(\/themes\/[^"]+)"/g,
        ),
        (m) => m[1],
      ),
    );
    assert.ok(urls.size > 0);
    for (const url of urls) assert.ok(request(url).length, url);
    const about = page("/about");
    assert.match(about, /data-resource-kind="SinglePage"/);
    assert.match(about, /class="halo-content"/);
    assert.match(about, /class="story-comments"/);
    assert.doesNotMatch(page("/privacy-policy"), /class="story-comments"/);
    assert.doesNotMatch(about, /data-reader-tools/);
    assert.match(page("/tags/halo?language=en-US"), /<span>1 post<\/span>/);
    const category = page("/categories/default");
    assert.match(category, /data-resource-kind="Category"/);
    assert.match(
      category,
      /class="filter-list"><a href="\/">全部分类<\/a>[\s\S]*<a href="\/categories\/default" aria-current="page">/,
    );
    const tag = page("/tags/halo");
    assert.match(tag, /data-resource-kind="Tag"/);
    assert.match(tag, /href="\/tags\/halo" aria-current="page"/);
    assert.match(page("/categories?language=en"), /<h1>Categories<\/h1>/);
    const archive = page("/archives?language=en");
    assert.match(archive, /<title>Archives - Liquid Glass<\/title>/);
    assert.match(archive, /<time datetime="[^"]+">\d{2}\.\d{2}<\/time>/);
    assert.doesNotMatch(archive, /class="(?:cover|post-row|excerpt)"/);
    const year = archive.match(/<h2>(\d{4})<\/h2>/)?.[1];
    assert.ok(year && archive.includes(`href="/archives/${year}"`));
    for (const [kind, html] of Object.entries({
      home: page("/"),
      archive,
      category,
      tag,
    })) {
      for (const id of ["list-heading", "list-results", "list-pagination"]) {
        assert.equal(
          html.split(`id="${id}"`).length,
          2,
          `${kind} must have one #${id}`,
        );
      }
      assert.ok(html.includes(`id="list-results" data-kind="${kind}"`));
    }
    assert.match(page("/tags?language=fr"), /<h1>标签<\/h1>/);

    const system = JSON.parse(api(config));
    system.data.post = JSON.stringify({
      postPageSize: 1,
      archivePageSize: 1,
      authorPageSize: 1,
    });
    json(config, "PUT", system);

    json("/apis/content.halo.run/v1alpha1/tags", "POST", {
      apiVersion: "content.halo.run/v1alpha1",
      kind: "Tag",
      metadata: { name: "unused-tag" },
      spec: {
        displayName: "Unused",
        slug: "unused-tag",
        color: "#437ab8",
        description: "Tag description",
      },
    });
    const cloud = page("/tags?language=en");
    assert.match(cloud, /<h1>Tags<\/h1><span class="archive-total">1<\/span>/);
    assert.match(
      cloud,
      /class="tag-link" href="\/tags\/halo"[^>]*data-count="1"/,
    );
    assert.doesNotMatch(cloud, /href="\/tags\/unused-tag"/);

    function addCategory(name, parent, hidden = false) {
      json("/apis/content.halo.run/v1alpha1/categories", "POST", {
        apiVersion: "content.halo.run/v1alpha1",
        kind: "Category",
        metadata: { name },
        spec: {
          displayName: name,
          slug: name,
          priority: 0,
          parent,
          hideFromList: hidden,
          preventParentPostCascadeQuery: false,
        },
      });
    }
    addCategory("library");
    addCategory("chapter", "library");
    addCategory("unused", "chapter");
    addCategory("hidden-leaf", "chapter", true);
    await eventually(() => {
      const tree = page("/categories?language=en").match(
        /<nav class="category-tree"[\s\S]*?<\/nav>/,
      )?.[0];
      assert.ok(tree);
      assert.match(
        tree,
        /href="\/categories\/library"[\s\S]*?<details><summary aria-label="Subcategories of library"[\s\S]*?href="\/categories\/chapter"[\s\S]*?<details>[\s\S]*?href="\/categories\/unused"/,
      );
      assert.equal(tree.match(/href="\/categories\/unused"/g)?.length, 1);
      assert.doesNotMatch(tree, /hidden-leaf/);
    });
    await eventually(() =>
      assert.match(page("/categories/unused?language=en"), /No posts yet\./),
    );

    const posts = consoleApi + "posts";
    function publish(slug, publishTime) {
      const html =
        slug === "newest"
          ? '<h2 id="opening">Opening</h2>' +
            readFileSync("docs/rich-text.html", "utf8")
          : "<p>Sample content</p>";
      const post = JSON.parse(
        json(posts, "POST", {
          post: {
            apiVersion: "content.halo.run/v1alpha1",
            kind: "Post",
            metadata: { generateName: "post-", name: "" },
            spec: {
              title: slug,
              slug,
              publishTime,
              allowComment: slug === "newest",
              visible: "PUBLIC",
              deleted: false,
              pinned: slug === "newest",
              cover:
                slug === "newest"
                  ? "/themes/theme-liquid-glass/assets/prism.svg"
                  : "",
              priority: 0,
              publish: false,
              excerpt:
                slug === "newest"
                  ? { autoGenerate: false, raw: "A short introduction" }
                  : { autoGenerate: true },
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

    publish("middle");
    publish("newest");
    // Full-text search must work for visitors before any plugins are installed.
    const search = (keyword) =>
      JSON.parse(
        request(
          "/apis/api.halo.run/v1alpha1/indices/-/search",
          "-H",
          "Content-Type: application/json",
          "-d",
          JSON.stringify({
            keyword,
            limit: 20,
            highlightPreTag: "",
            highlightPostTag: "",
          }),
        ),
      ).hits;
    await eventually(() => {
      const [hit] = search("newest");
      assert.equal(hit?.title, "newest");
      assert.equal(hit.permalink, "/archives/newest");
    });
    assert.deepEqual(search("unmatchedkeyword"), []);
    await eventually(() => {
      const story = page("/archives/newest?language=en");
      assert.match(story, /class="story-deck">A short introduction</);
      assert.match(story, /class="story-hero"/);
      assert.match(story, /<h2 id="opening">Opening<\/h2>/);
      assert.match(story, /class="halo-content"[\s\S]+data-type="gallery"/);
      assert.match(story, /class="halo-table-wrapper"/);
      assert.match(story, /data-type="taskList"/);
      assert.match(story, /class="footnotes"/);
      assert.match(story, /data-label="Table of contents"/);
      assert.match(story, /data-tools="Article tools"/);
      assert.match(story, /data-share="Share"/);
      assert.match(story, /data-permalink="\/archives\/newest"/);
      assert.match(story, /class="story-near"/);
      const simple = page("/archives/middle");
      assert.doesNotMatch(simple, /id="post-comments"/);
      assert.match(simple, /data-tools="文章工具"/);
      assert.doesNotMatch(simple, /class="story-(?:deck|hero)"/);
      assert.equal(simple.match(/<p>Sample content<\/p>/g)?.length, 1);
    });
    json(themeConfig, "PUT", { layout: { home: "double", cover: "left" } });
    await eventually(() => {
      const html = page("/");
      assert.match(html, /data-cover="left"/);
      assert.match(html, /<button\s+disabled\s*>上一页<\/button>/);
      assert.match(html, /rel="next"\s+href="\/page\/2"/);
      assert.doesNotMatch(html, /rel="prev"/);
      const list = html.match(/<ul\s+class="posts"[\s\S]*?<\/ul>/)?.[0];
      assert.match(list, /class="post-row featured"/);
      assert.match(list, /class="pin"/);
      assert.equal(list.match(/href="\/archives\/newest"/g)?.length, 1);
      assert.equal(list.match(/class="cover"/g)?.length, 1);
    });
    const secondPage = () => page("/page/2?language=en");
    const wideFeed = await eventually(() => {
      const feed = secondPage();
      assert.match(feed, /rel="prev"\s+href="\/"\s*>Previous</);
      assert.match(feed, /rel="next"\s+href="\/page\/3"\s*>Next</);
      assert.match(feed, /aria-current="page"\s*>2 \/ 3</);
      assert.match(feed, /href="\/archives\/middle"/);
      assert.match(feed, /home-sidebar/);
      assert.doesNotMatch(feed, /class="intro"|class="post-row featured"/);
      return feed;
    });
    const last = page("/page/3?language=en");
    assert.match(last, /rel="prev"\s+href="\/page\/2"/);
    assert.match(last, /<button\s+disabled\s*>Next<\/button>/);
    assert.doesNotMatch(last, /rel="next"/);
    setLayout("single");
    const feedLinks = (html) =>
      html
        .match(/<div class="feed [\s\S]*?<\/nav>[\s\S]*?<\/nav>/)?.[0]
        .match(/href="\/(?:archives|page)\/[^"]+"/g);
    await eventually(() => {
      const feed = secondPage();
      assert.doesNotMatch(feed, /home-sidebar/);
      assert.deepEqual(feedLinks(feed), feedLinks(wideFeed));
    });

    // Only one post is visible per page. Year options must still include
    // earlier years and report annual totals regardless of the current page.
    publish("earlier", "2001-06-15T12:00:00Z");
    await eventually(() => {
      const filtered = page(`/archives/${year}/page/2?language=en`);
      assert.match(filtered, /aria-current="page"\s*>2 \/ 3</);
      assert.match(filtered, /<span>2001<\/span><span>1<\/span>/);
      assert.ok(
        filtered.includes(`href="/archives/${year}" aria-current="page"`),
      );
      assert.ok(filtered.includes(`<h2>${year}</h2><span>3</span>`));
      assert.equal(filtered.match(/<time datetime=/g)?.length, 1);
      const month = page("/archives/2001/06");
      assert.match(month, /<span>2001\/06<\/span>/);
      assert.match(month, /<span>全年 1 篇<\/span>/);
      assert.match(month, /<span>earlier<\/span>/);
      assert.match(month, /id="list-pagination"><\/div>/);
      assert.match(page("/archives/2000?language=en"), /No posts yet\./);
    });

    await t.test(
      "Author archives, error fallback and independent SEO options",
      async () => {
        const owner = "/authors/themecheck";
        assert.match(home, /class="byline"\s+href="\/authors\/themecheck"/);
        assert.match(only, /class="story-author" href="\/authors\/themecheck"/);
        assert.doesNotMatch(
          only,
          /rel="canonical"|property="og:|application\/ld\+json/,
        );
        const missing = request(
          "/no-such-page?language=en",
          "--no-fail",
          "-H",
          "Accept: text/html",
          "-w",
          "%{http_code}",
        );
        assert.ok(missing.endsWith("404"));
        assert.match(missing, /class="page-content error-page"/);
        assert.match(missing, /<h1>Page not found<\/h1>/);
        assert.match(missing, /name="robots" content="noindex"/);
        assert.match(missing, /data-error-search/);
        assert.doesNotMatch(missing, /rel="canonical"|application\/ld\+json/);

        const setSeo = (metadata, structuredData) =>
          json(themeConfig, "PUT", { seo: { metadata, structuredData } });
        setSeo(false, true);
        const story = await eventually(() => {
          const html = page("/archives/newest");
          assert.match(html, /application\/ld\+json/);
          assert.doesNotMatch(html, /rel="canonical"|property="og:/);
          return html;
        });
        const schema = JSON.parse(
          story.match(
            /<script type="application\/ld\+json">([\s\S]*?)<\/script>/,
          )[1],
        );
        assert.equal(schema["@type"], "BlogPosting");
        assert.equal(schema.headline, "newest");
        assert.equal(schema.url, base + "/archives/newest");
        assert.equal(schema.author.url, base + owner);
        assert.equal(
          schema.image,
          base + "/themes/theme-liquid-glass/assets/prism.svg",
        );
        assert.ok(
          Date.parse(schema.dateModified) >= Date.parse(schema.datePublished),
        );

        setSeo(true, false);
        await eventually(() => {
          const html = page("/tags/unused-tag");
          assert.match(
            html,
            /property="og:description" content="Tag description"/,
          );
          assert.match(
            html,
            /name="twitter:description" content="Tag description"/,
          );
        });
        await eventually(() => {
          const html = page("/archives/newest");
          assert.match(html, /property="og:type" content="article"/);
          assert.match(
            html,
            /name="twitter:card" content="summary_large_image"/,
          );
          assert.doesNotMatch(html, /application\/ld\+json/);
        });
        for (const path of [
          "/",
          "/page/2",
          "/archives/" + year + "/page/2",
          "/archives/2001/06",
          "/about",
          "/tags",
          "/tags/halo",
          "/categories",
          "/categories/default",
          owner,
          owner + "/page/2",
        ]) {
          const html = page(path + "?language=en");
          assert.deepEqual(
            Array.from(
              html.matchAll(/rel="canonical" href="([^"]+)"/g),
              (m) => m[1],
            ),
            [base + path],
            path,
          );
          assert.ok(
            html.includes('property="og:url" content="' + base + path + '"'),
            path,
          );
          assert.doesNotMatch(html, /application\/ld\+json/);
          if (path.endsWith("/page/2"))
            assert.match(html, /<title>[^<]*Page 2/);
          if (path === "/archives/2001/06")
            assert.match(
              html,
              /<title>Archives · 2001\/06 - Liquid Glass<\/title>/,
            );
        }
        const author = page(owner);
        assert.match(author, /class="author-profile"/);
        assert.match(author, /id="list-results" data-kind="author"/);
        assert.match(author, /href="\/authors\/themecheck\/page\/2"/);
        assert.doesNotMatch(author, /class="byline"/);
      },
    );

    await t.test(
      "Reload, upgrade and reinstall the ZIP on a populated site",
      async () => {
        const previous = JSON.parse(api(themeConfig));
        const settings = {
          layout: { home: "double", list: "compact", intro: "content" },
          appearance: {
            ...pair,
            accentMode: "separate",
            lens: false,
            wallpaperBlur: 0,
          },
          sidebar: { modules: ["stats", "profile"] },
          seo: { metadata: false, structuredData: true },
        };
        const posts = () =>
          JSON.parse(api("/apis/api.content.halo.run/v1alpha1/posts?size=20"))
            .items.map(({ metadata }) => metadata.name)
            .sort();
        const originalIds = posts();
        assert.ok(originalIds.length >= 4);
        const verify = () =>
          eventually(() => {
            verifyLayout();
            const active = JSON.parse(api(themeConfig));
            // The installer may fill in missing defaults, but never overwrite a saved field.
            for (const [group, values] of Object.entries(settings))
              for (const [key, value] of Object.entries(values))
                assert.deepEqual(
                  active[group]?.[key],
                  value,
                  group + "." + key,
                );
            const html = page("/");
            assert.match(html, /data-layout="double"/);
            assert.match(html, /data-list="compact"/);
            assert.match(html, /data-lens="false"/);
            assert.doesNotMatch(html, /rel="canonical"/);
            assert.match(page("/archives/newest"), /application\/ld\+json/);
            assert.deepEqual(posts(), originalIds);
          });
        json(themeConfig, "PUT", settings);
        await verify();
        api(theme + "/reload", "-X", "PUT");
        await verify();
        upload(theme + "/upgrade");
        await verify();

        const deactivate = async () => {
          api(consoleApi + "themes/theme-earth/activation", "-X", "PUT");
          await eventually(() =>
            assert.doesNotMatch(
              request("/", "-H", "Accept: text/html"),
              /class="page-shell"/,
            ),
          );
        };
        await deactivate();
        api(theme + "/activation", "-X", "PUT");
        await verify();
        await deactivate();
        api(
          "/apis/theme.halo.run/v1alpha1/themes/" + metadata.name,
          "-X",
          "DELETE",
        );
        await eventually(() => {
          const themes = JSON.parse(api(consoleApi + "themes")).items;
          assert.ok(
            !themes.some((item) => item.metadata.name === metadata.name),
          );
        });
        assert.deepEqual(posts(), originalIds);
        install();
        json(themeConfig, "PUT", previous);
        await eventually(() => {
          verifyLayout();
          assert.match(page("/archives/newest"), /class="halo-content"/);
          assert.deepEqual(posts(), originalIds);
        });
      },
    );

    await t.test(
      "Sidebar counts complete months across year and post page boundaries",
      async () => {
        const previous = JSON.parse(api(themeConfig));
        // The fixture already has posts this month and in June 2001.
        for (let i = 1; i <= 12; i++) {
          const month = String(i).padStart(2, "0");
          publish("archive-" + month, `2000-${month}-15T12:00:00Z`);
        }
        publish("archive-extra", "2000-03-03T12:00:00Z");
        json(themeConfig, "PUT", {
          layout: { home: "double" },
          sidebar: { modules: ["archives"] },
        });
        await eventually(() => {
          const sidebar = page("/").match(/<aside\b[\s\S]*?<\/aside>/)?.[0];
          assert.ok(sidebar);
          assert.equal(sidebar.match(/class="side-row"/g)?.length, 12);
          assert.match(sidebar, /href="\/archives\/2001\/06"/);
          assert.match(
            sidebar,
            /href="\/archives\/2000\/03">\s*<span>2000 · 03<\/span>\s*<span>2<\/span>/,
          );
          assert.doesNotMatch(sidebar, /href="\/archives\/2000\/0[12]"/);
        });
        json(themeConfig, "PUT", previous);
      },
    );

    await t.test(
      "Built-in navigation works when the site has no menus at all",
      async () => {
        // Halo 2.28.1 throws when getPrimary() has no menu to resolve.
        const settings = JSON.parse(api(themeConfig));
        json(themeConfig, "PUT", {
          ...settings,
          appearance: { ...settings.appearance, builtinNav: true },
        });
        const menus = "/api/v1alpha1/menus";
        for (const menu of JSON.parse(api(menus)).items) {
          api(menus + "/" + menu.metadata.name, "-X", "DELETE");
        }
        await eventually(() => {
          assert.equal(JSON.parse(api(menus)).total, 0);
          const nav = page("/about").match(
            /<nav class="primary[^>]*>[\s\S]*?<\/nav>/,
          )?.[0];
          for (const href of ["/", "/archives", "/tags", "/categories"]) {
            assert.ok(nav?.includes(`href="${href}"`), href);
          }
        });
      },
    );

    // Optional offline plugin coverage in the same disposable Halo instance.
    const jars = process.env.HALO_TEST_PLUGINS;
    if (!jars) return;
    await t.test(
      "Plugin lists, detail pages and link applications",
      async () => {
        const plugins = consoleApi + "plugins/";
        for (const [name, version] of [
          ["Moments", "1.19.0"],
          ["Photos", "2.1.2"],
          ["Links", "2.6.0"],
        ]) {
          const kind = name.toLowerCase();
          const jar = `plugin-${kind}-${version}.jar`;
          docker("cp", jars + "/" + jar, id + ":/tmp/" + jar);
          api(plugins + "install", "-F", "file=@/tmp/" + jar);
          json(plugins + "Plugin" + name + "/plugin-state", "PUT", {
            enable: true,
            async: false,
          });
          await eventually(() => {
            const empty = page("/" + kind + "?language=en");
            assert.ok(
              empty.includes('id="list-results" data-kind="' + kind + '"'),
            );
            assert.ok(empty.includes('class="empty"'));
          });
        }
        function create(kind, name, spec) {
          const apiVersion =
            kind === "Moment"
              ? "moment.halo.run/v1alpha1"
              : "core.halo.run/v1alpha1";
          json(`/apis/${apiVersion}/${kind.toLowerCase()}s`, "POST", {
            apiVersion,
            kind,
            metadata: { name },
            spec,
          });
        }
        const url = "/themes/theme-liquid-glass/assets/prism.svg";
        const releaseTime = "2024-01-02T04:00:00Z";
        create("Moment", "first-note", {
          owner: "themecheck",
          releaseTime,
          approved: true,
          approvedTime: releaseTime,
          visible: "PUBLIC",
          tags: ["notes"],
          content: {
            html: "<p>Field notes</p>",
            raw: "Field notes",
            medium: [{ type: "PHOTO", url }],
          },
        });
        create("PhotoGroup", "field", { displayName: "Field", priority: 1 });
        create("Photo", "field-photo", {
          url,
          groupName: "field",
          displayName: "Field photo",
          priority: 1,
        });
        create("Link", "sample-site", {
          url: "https://example.org",
          displayName: "Another site",
          priority: 1,
        });
        await eventually(() => {
          assert.match(
            page("/moments?tag=notes"),
            /href="\/moments\/first-note"/,
          );
          assert.match(page("/moments/first-note"), /<p>Field notes<\/p>/);
          assert.match(
            page("/photos?group=field"),
            /href="\/photos\/field-photo\?group=field/,
          );
          const photo = page("/photos/field-photo?group=field");
          assert.match(photo, /<h1>Field photo<\/h1>/);
          assert.ok(
            photo.includes(`rel="canonical" href="${base}/photos/field-photo"`),
          );
          const links = page("/links?language=en");
          assert.ok(
            links.includes("Other links") && links.includes("Another site"),
          );
          assert.ok(!links.includes("/links/apply/submit"));
        });
        const settings = plugins + "PluginLinks/json-config";
        const cfg = JSON.parse(api(settings));
        json(settings, "PUT", {
          ...cfg,
          application: {
            ...cfg.application,
            enabled: true,
            selfSubmission: { enabled: true },
          },
        });
        await eventually(() => {
          const form = page("/links?applied=error&message=Invalid");
          assert.ok(/<details class="link-apply" open/.test(form));
          assert.ok(form.includes('action="/links/apply/submit"'));
          assert.ok(/name="_csrf"[^>]*value="[^"]+"/.test(form));
          assert.ok(form.includes('role="alert">Invalid</p>'));
          assert.ok(page("/links?applied=success").includes('role="status"'));
          assert.ok(!page("/links").includes('class="link-apply" open'));
        });
      },
    );
    await t.test(
      "PluginLinks renders its own template inside the theme layout",
      async () => {
        // Only the disposable container has this override moved out of the way.
        const templates = `/root/.halo2/themes/${metadata.name}/templates`;
        docker("exec", id, "mv", templates + "/links.html", "/tmp/links.html");
        api(theme + "/reload", "-X", "PUT");
        await eventually(() => {
          const html = page("/links");
          assert.equal(html.match(/<title>/g)?.length, 1);
          assert.match(html, /<title>[^<]+ - Liquid Glass<\/title>/);
          assert.match(html, /<style>\s*\.links nav [\s\S]*<\/head>/);
          assert.match(html, /<section class="links">[\s\S]*Another site/);
          assert.match(html, /class="wallpaper"/);
        });
      },
    );
  },
);
