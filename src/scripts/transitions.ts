import Swup from "swup";
import SwupA11yPlugin from "@swup/a11y-plugin";
import SwupHeadPlugin from "@swup/head-plugin";
import SwupPreloadPlugin from "@swup/preload-plugin";
import SwupScrollPlugin from "@swup/scroll-plugin";
import { refreshNavigation } from "./navigation";
import { initSearch } from "./search-dialog";
import {
  listFragments,
  measureList,
  setupListTransitions,
} from "./list-transitions";
import { initContent } from "./home";
import { isSwitchingTheme } from "./theme";

const scroll = new SwupScrollPlugin({
  // Respect the space reserved for the fixed header on anchor visits.
  offset: (_, container) =>
    parseFloat(getComputedStyle(container).scrollPaddingTop) || 0,
});
const swup = new Swup({
  containers: ["#swup"],
  linkSelector: ".mast a[href], main a[href], .credits a[href]",
  // Keep the fixed wallpaper and glass controls live during the transition.
  native: true,
  animateHistoryBrowsing: true,
  animationSelector: false,
  plugins: [
    listFragments,
    scroll,
    new SwupA11yPlugin({
      announcements: { visit: "{title}", url: "{url}" },
    }),
    // Preload on intent only. Avoid re-fetching the current Halo response.
    new SwupPreloadPlugin({ preloadInitialPage: false, throttle: 2 }),
    // React hoists glass styles into the head. A visit can also overlap a theme sweep.
    new SwupHeadPlugin({
      persistTags:
        'style[data-href^="liquid-glass"],style[data-sweep-css],style[data-sweep-cut]',
    }),
  ],
  ignoreVisit: (url, { el }) =>
    !!el?.closest(
      '[data-no-swup], [download], [target]:not([target="_self"]), [rel~="external"]',
    ) ||
    /^\/(?:console|uc|login|logout|signup|oauth2|apis?|upload|themes|plugins|actuator)(?:[/?#]|$)/.test(
      url,
    ) ||
    /\.(?:pdf|zip|xml|json|webp|png|jpe?g|svg|gif|mp[34])(?:[?#]|$)/i.test(url),
});

const navigate = (url: string) => swup.navigate(url);
const search = initSearch(navigate);
const flow = document.querySelector<HTMLElement>(".page-flow")!;
let content = initContent(navigate, search.open);
content.enhance();

// Swup's scroll cache is keyed by URL. Two visits to the same list can
// have different reading positions in the browser's history.
const positions = new Map<number, number>();
let entry: number | undefined = history.state?.index;

// Keep the current page live until Halo has returned the next one.
swup.hooks.on("visit:start", (visit) => {
  if (entry != null) positions.set(entry, window.scrollY);
  search.close();
  visit.animation.wait = visit.animation.animate;
});

setupListTransitions(swup);

let outgoingY = 0;
swup.hooks.on("animation:out:end", (visit) => {
  if (visit.to.hash || isSwitchingTheme()) {
    visit.animation.native = false;
  }
  if (visit.animation.native) outgoingY = window.scrollY;
});

// The scroll plugin normally waits a frame. Restore inside the snapshot
// instead, including history visits to fragments and reduced-motion visits.
swup.hooks.before("content:scroll", (visit) => {
  entry = history.state?.index;
  if (!visit.history.popstate && (visit.fragmentVisit || visit.to.hash)) return;
  const top =
    visit.history.popstate && entry != null ? positions.get(entry) : 0;
  window.scrollTo({ top: top ?? 0, left: 0, behavior: "instant" });
  visit.scroll.scrolledToContent = true;
});

let finishList: ReturnType<typeof measureList> | undefined;
swup.hooks.before("content:replace", (visit) => {
  if (visit.fragmentVisit) {
    finishList = measureList(visit);
    content.releaseList();
  } else content.dispose();
});
swup.hooks.on("page:view", (visit) => {
  refreshNavigation();
  if (visit.fragmentVisit && visit.to.document) {
    content.updateList(visit.to.document);
    finishList?.(visit.to.document);
    finishList = undefined;
    return;
  }
  // DOMParser leaves scripts inert. Replay only the comment plugin's own
  // PJAX entry point, never scripts from the article or other page regions.
  for (const script of document.querySelectorAll<HTMLScriptElement>(
    "#swup .page-shell > .page-content > .story-comments > script[data-pjax]",
  )) {
    const fresh = document.createElement("script");
    for (const attr of script.attributes)
      fresh.setAttribute(attr.name, attr.value);
    fresh.textContent = script.textContent;
    script.replaceWith(fresh);
  }
  content = initContent(navigate, search.open);
  const main = document.getElementById("swup")!;
  const page = main.querySelector('.pagination [aria-current="page"]');
  if (page) visit.a11y.announce = `${document.title} · ${page.textContent}`;
  visit.a11y.focus =
    !visit.to.hash && !visit.history.popstate ? "#swup" : false;
  if (!visit.animation.animate || visit.to.hash || isSwitchingTheme()) return;
  if (visit.animation.native) {
    // The group is positioned at the new scroll offset. Hold the outgoing
    // image at its original viewport position while it fades away.
    document.documentElement.style.setProperty(
      "--page-exit-offset",
      `${window.scrollY - outgoingY}px`,
    );
  } else {
    flow.classList.add("page-enter");
  }
});

swup.hooks.on("animation:in:await", async () => {
  if (!flow.classList.contains("page-enter")) return;
  await Promise.allSettled(
    flow.getAnimations().map((animation) => animation.finished),
  );
});

function clearTransition() {
  flow.classList.remove("page-enter");
  document.documentElement.style.removeProperty("--page-exit-offset");
}
swup.hooks.on("visit:abort", clearTransition);
swup.hooks.on("visit:end", () => {
  clearTransition();
  content.enhance();
});
