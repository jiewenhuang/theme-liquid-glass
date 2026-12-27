import SwupFragmentPlugin from "@swup/fragment-plugin";
import type Swup from "swup";
import type { Visit } from "swup";
import { isSwitchingTheme } from "./theme";

// Halo also uses /archives/:slug for articles. Only numeric year/month
// paths belong to the archive, and the collection indexes stay separate.
function route(prefix: string, tail: string) {
  const path = prefix
    .replace(/\/+$/, "")
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp("^" + path + tail + "(?:/page/\\d+)?/?(?:\\?.*)?$");
}
const {
  archives = "/archives",
  categories = "/categories",
  tags = "/tags",
} = document.body.dataset;
const lists = [
  route("", ""),
  route("/moments", ""),
  route("/photos", ""),
  route("/links", ""),
  route(archives, "(?:/\\d{4}(?:/\\d{2})?)?"),
  route(categories, "/[^/?]+"),
  route(tags, "/[^/?]+"),
  route("/authors", "/[^/?]+"),
];

export const listFragments = new SwupFragmentPlugin({
  rules: lists.map((path) => ({
    from: path,
    to: path,
    containers: ["#list-heading", "#list-results", "#list-pagination"],
    if: (visit) =>
      !visit.to.hash && !visit.trigger.el?.closest(".mast, .credits"),
    scroll: false,
    focus: false,
  })),
});

const fromPager = (visit: Visit) => !!visit.trigger.el?.closest(".pagination");

// Start scrolling while Halo prepares the response, before the list shrinks.
function returnToList(swup: Swup, visit: Visit) {
  if (window.scrollY <= 0) return;
  return new Promise<void>((resolve) => {
    const stop = swup.hooks.on("scroll:end", finish);
    const cancel = swup.hooks.on("visit:abort", finish);
    const timeout = window.setTimeout(finish, 700);
    const frame = requestAnimationFrame(() => {
      swup.scrollTo?.(0, visit.scroll.animate);
      if (!visit.scroll.animate) finish();
    });
    function finish() {
      clearTimeout(timeout);
      cancelAnimationFrame(frame);
      stop();
      cancel();
      resolve();
    }
  });
}

export function setupListTransitions(swup: Swup) {
  const scrolling = new WeakMap<Visit, Promise<void>>();
  swup.hooks.on("visit:start", (visit) => {
    if (!visit.fragmentVisit) return;
    visit.animation.native = false;
    visit.animation.wait = true;
    if (fromPager(visit) || visit.trigger.el?.closest(".moment-tag")) {
      const done = returnToList(swup, visit);
      if (done) scrolling.set(visit, done);
    }
  });

  swup.hooks.before("visit:transition", async (visit) => {
    if (!visit.fragmentVisit) return;
    await scrolling.get(visit);
    const next = visit.to.document;
    // A redirect or a changed Halo route can resolve to another template.
    if (
      !next ||
      visit.containers.some((selector) => !next.querySelector(selector)) ||
      next.getElementById("list-results")?.dataset.kind !==
        document.getElementById("list-results")?.dataset.kind
    ) {
      visit.fragmentVisit = undefined;
      visit.containers = swup.options.containers;
      visit.animation.scope = "html";
      visit.animation.selector = false;
      visit.animation.native = swup.options.native;
      return;
    }
    if (isSwitchingTheme()) visit.animation.animate = false;
    visit.animation.selector = "#list-results";
  });

  swup.hooks.on("visit:abort", (visit) => {
    if (visit.fragmentVisit) swup.classes.clear();
  });
}

function resizeBlock(element: HTMLElement, before: number, after: number) {
  if (Math.abs(after - before) <= 1) return;
  element.animate(
    [
      { height: before + "px", overflow: "clip" },
      { height: after + "px", overflow: "clip" },
    ],
    { duration: 220, easing: "cubic-bezier(0.2,0,0,1)" },
  );
}

export function measureList(visit: Visit) {
  const frame = document.querySelector<HTMLElement>(".list-frame")!;
  const before = frame.offsetHeight;
  const intro = document.querySelector<HTMLElement>(
    ".home #list-heading",
  )?.offsetHeight;
  // The React pager releases its anchor before Swup swaps the containers.
  const paginating = fromPager(visit);
  if (paginating) visit.a11y.focus = "#list-results";
  else if (visit.trigger.el?.closest(".filter-list"))
    visit.a11y.focus = ".filters summary";
  return (next: Document) => {
    const shell = document.querySelector<HTMLElement>(".page-shell")!;
    const source = next.querySelector<HTMLElement>(".page-shell")!;
    for (const key of ["resourceName", "resourceKind", "resourceGroup"]) {
      const value = source.dataset[key];
      if (value == null) delete shell.dataset[key];
      else shell.dataset[key] = value;
    }
    // History needs the final height immediately to restore a deep position.
    if (
      visit.animation.animate &&
      !visit.history.popstate &&
      !isSwitchingTheme()
    ) {
      // The first page has an optional intro. Reveal it without a scroll
      // correction that would put the site title behind the fixed mast.
      const heading = document.getElementById("list-heading")!;
      const height = heading.offsetHeight;
      resizeBlock(frame, before, frame.offsetHeight);
      if (intro != null) resizeBlock(heading, intro, height);
    }
    const page = document.querySelector(
      ".pagination [aria-current]",
    )?.textContent;
    const label = document.querySelector("#list-heading h1")?.textContent;
    const selected = document.querySelector(
      ".year-filter summary span, .collection-header .filters summary span",
    )?.textContent;
    visit.a11y.announce = [
      label,
      selected,
      document.querySelector("#list-heading :is(p,.archive-total)")
        ?.textContent,
      page,
    ]
      .filter(Boolean)
      .join(" · ");
  };
}
