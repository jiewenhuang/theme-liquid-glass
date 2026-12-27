import assert from "node:assert/strict";
import test from "node:test";

import {
  renderDialectElement,
  validateDialectTagName,
} from "../src/renderer/render-element.ts";
import { validateCommentProps } from "../src/renderer/validate-props.ts";
import {
  absolutizeDevUrls,
  findRelativeDevUrls,
} from "../src/dev/dev-assets.ts";

test("renders and escapes a paired Thymeleaf block", () => {
  const html = renderDialectElement({
    tag: "th:block",
    attributes: {
      "th:if": "${posts.total > 0 && posts.items != null}",
      title: 'A "quoted" value',
    },
    content: "<article>content</article>",
  });

  assert.equal(
    html,
    '<th:block th:if="${posts.total &gt; 0 &amp;&amp; posts.items != null}" title="A &quot;quoted&quot; value"><article>content</article></th:block>',
  );
});

test("keeps Halo 2.28 message, resource and Finder expressions through dev rewriting", () => {
  const html = renderDialectElement({
    tag: "th:block",
    attributes: {
      "th:with":
        "cursor=${postFinder.cursor(_resourceReference.name, {sort: {'spec.publishTime,desc'}})}",
      "th:text": "#{posts.count(${posts.total})}",
    },
    content: '<img th:src="${site.darkLogo}">',
  });
  assert.equal(
    absolutizeDevUrls(html, "http://localhost:4321"),
    `<th:block th:with="cursor=\${postFinder.cursor(_resourceReference.name, {sort: {'spec.publishTime,desc'}})}" th:text="#{posts.count(\${posts.total})}"><img th:src="\${site.darkLogo}"></th:block>`,
  );
});

test("renders a self-closing Halo comment", () => {
  assert.equal(
    renderDialectElement({
      tag: "halo:comment",
      attributes: {
        group: "content.halo.run",
        kind: "Post",
        "th:attr": "name=${post.metadata.name}",
      },
      selfClosing: true,
    }),
    '<halo:comment group="content.halo.run" kind="Post" th:attr="name=${post.metadata.name}" />',
  );
});

test("validates generic dialect names and attribute values", () => {
  assert.doesNotThrow(() => validateDialectTagName("plugin:custom-widget"));
  assert.throws(
    () => validateDialectTagName("plugin custom"),
    /Invalid dialect/,
  );
  assert.throws(
    () =>
      renderDialectElement({
        tag: "th:block",
        attributes: { "th:if": true },
      }),
    /requires a string value/,
  );
  assert.throws(
    () =>
      renderDialectElement({
        tag: "th:block",
        attributes: { "set:html": "unsafe" },
      }),
    /cannot be forwarded/,
  );
});

test("validates the comment resource name", () => {
  assert.doesNotThrow(() =>
    validateCommentProps({
      group: "content.halo.run",
      kind: "Post",
      "th:attr": "class='comment', name=${post.metadata.name}",
    }),
  );
  assert.throws(
    () =>
      validateCommentProps({
        group: "content.halo.run",
        kind: "Post",
        "th:attr": "class='comment'",
      }),
    /requires name/,
  );
});

test("absolutizes Vite and Astro Island development URLs only", () => {
  const html = [
    '<script type="module" src="/@vite/client"></script>',
    '<script type="module" src="/src/styles/global.css"></script>',
    '<astro-island component-url="/src/components/App.tsx" renderer-url="/node_modules/@astrojs/react/client.js" before-hydration-url="/@id/astro:before-hydration"></astro-island>',
    '<a href="/post/example">Read</a>',
    '<img src="/themes/theme-liquid-glass/assets/logo.svg">',
  ].join("");

  const output = absolutizeDevUrls(
    html,
    "http://localhost:4321",
    "/themes/theme-liquid-glass",
  );

  assert.match(output, /src="http:\/\/localhost:4321\/@vite\/client"/);
  assert.match(
    output,
    /src="http:\/\/localhost:4321\/src\/styles\/global.css"/,
  );
  assert.match(
    output,
    /component-url="http:\/\/localhost:4321\/src\/components\/App.tsx"/,
  );
  assert.match(
    output,
    /renderer-url="http:\/\/localhost:4321\/node_modules\/@astrojs\/react\/client.js"/,
  );
  assert.match(
    output,
    /before-hydration-url="http:\/\/localhost:4321\/@id\/astro:before-hydration"/,
  );
  assert.match(output, /href="\/post\/example"/);
  assert.match(output, /src="\/themes\/theme-liquid-glass\/assets\/logo.svg"/);
  assert.deepEqual(findRelativeDevUrls(output), []);
});

test("rewrites srcset and CSS URLs without serializing Halo dialect markup", () => {
  const html = [
    "<!doctype html>",
    '<halo:comment group="content.halo.run" kind="Post" th:attr="name=${post.metadata.name}" />',
    '<img srcset="/src/small.png 1x, /_astro/large.webp 2x, https://cdn.example.com/image.webp 3x">',
    "<div style=\"background-image: url('/src/card.png')\"></div>",
    '<style>.hero { background: url("/_astro/hero.svg") }</style>',
    "<script>const example = 'src=\"/src/do-not-touch.js\"';</script>",
  ].join("\n");

  const output = absolutizeDevUrls(html, "http://localhost:4321");

  assert.match(
    output,
    /srcset="http:\/\/localhost:4321\/src\/small\.png 1x, http:\/\/localhost:4321\/_astro\/large\.webp 2x, https:\/\/cdn\.example\.com\/image\.webp 3x"/,
  );
  assert.match(output, /url\('http:\/\/localhost:4321\/src\/card\.png'\)/);
  assert.match(output, /url\("http:\/\/localhost:4321\/_astro\/hero\.svg"\)/);
  assert.match(
    output,
    /<halo:comment group="content\.halo\.run" kind="Post" th:attr="name=\$\{post\.metadata\.name\}" \/>/,
  );
  assert.match(output, /const example = 'src="\/src\/do-not-touch\.js"'/);
  assert.deepEqual(findRelativeDevUrls(output), []);
});

test("preserves regular Halo routes, public assets, data URLs and anchors", () => {
  const html = [
    '<a href="/posts/example">Post</a>',
    '<img src="/themes/theme-liquid-glass/assets/logo.svg">',
    '<img src="data:image/svg+xml,%3Csvg%3E">',
    '<a href="#comments">Comments</a>',
    '<a href="/@jevon">Profile</a>',
    '<a href="/src">Source page</a>',
    '<div th:style="|background:url(${post.spec.cover})|"></div>',
  ].join("");

  assert.equal(absolutizeDevUrls(html, "https://astro-dev.example.com"), html);
  assert.deepEqual(findRelativeDevUrls(html), []);
});

test("removes only the diagnostic timing on actual Astro islands", () => {
  const render = (time: number) =>
    absolutizeDevUrls(
      `<astro-island server-render-time="${time}" props="{}"></astro-island><div server-render-time="10"></div>`,
      "http://localhost:4322",
    );
  assert.equal(render(0.102), render(0.4));
  assert.doesNotMatch(render(0.102), /0\.102/);
  assert.match(render(1), /<div server-render-time="10">/);
});
