import { glassEnabled, loadGlass, motion } from "./theme";
import { initArticle } from "./article";
document.addEventListener("pointerdown", (event) => {
  const filters = document.querySelector<HTMLDetailsElement>(
    ".filters details[open]",
  );
  if (filters && !filters.contains(event.target as Node)) filters.open = false;
});
document.addEventListener("keydown", (event) => {
  if (event.key !== "Escape") return;
  const filters = document.querySelector<HTMLDetailsElement>(
    ".filters details[open]",
  );
  if (filters) {
    filters.open = false;
    filters.querySelector("summary")?.focus();
  }
});
function watchCovers(signal: AbortSignal) {
  // WebKit logs a canvas read error even when the kit catches it. Keep
  // cross-origin images on the page but out of the refraction snapshot.
  for (const image of document.images) {
    const source = image.currentSrc || image.src;
    if (
      image.crossOrigin === null &&
      /^https?:/.test(source) &&
      !source.startsWith(location.origin + "/")
    )
      image.dataset.glassSkip = "";
  }
  // A gallery cover can expire independently of the full-size photo.
  for (const image of document.querySelectorAll<HTMLImageElement>(
    "#swup .author-mark img, #swup .link-logo img, #swup img[data-original]",
  )) {
    function recover() {
      const original = image.dataset.original;
      if (original && image.getAttribute("src") !== original) {
        image.src = original;
      } else if (!image.closest(".photo-strip")) image.hidden = true;
    }
    image.addEventListener("error", recover, { signal });
    if (image.complete && !image.naturalWidth) recover();
  }
  // An absent or unreachable thumbnail should give its space back to the title.
  for (const image of document.querySelectorAll<HTMLImageElement>(
    ".cover img",
  )) {
    const hide = () => {
      image.closest<HTMLElement>(".cover")!.hidden = true;
    };
    if (image.complete && !image.naturalWidth) hide();
    else image.addEventListener("error", hide, { once: true, signal });
  }
}

export function initContent(
  navigate: (url: string) => void,
  openSearch: () => void,
) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  initArticle(signal);
  const back = document.querySelector<HTMLButtonElement>(
    ".error-page > .error-back",
  );
  if (back && history.length > 1) {
    back.hidden = false;
    back.addEventListener("click", () => history.back(), { signal });
  }
  const search = document.querySelector<HTMLButtonElement>(
    ".error-page > .error-actions [data-error-search]",
  );
  if (search) {
    search.hidden = false;
    search.addEventListener("click", openSearch, { signal });
  }
  const captcha = document.querySelector<HTMLImageElement>(
    ".link-apply [data-captcha] img",
  );
  captcha?.parentElement?.addEventListener(
    "click",
    () => {
      captcha.src = "/links/apply/captcha?t=" + Date.now();
    },
    { signal },
  );
  const filters = document.querySelector<HTMLElement>("#swup .filters");
  const cloud = document.querySelector<HTMLElement>("#swup .tag-index");
  if (cloud) {
    // Sort the actual links so keyboard order matches the visual order.
    const tags = Array.from(cloud.querySelectorAll<HTMLAnchorElement>("a"));
    tags.sort((a, b) => Number(b.dataset.count) - Number(a.dataset.count));
    for (const link of tags) {
      link.title = link.querySelector(".tag-name")!.textContent;
      const color = link.dataset.color;
      if (color && /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(color))
        link.style.setProperty("--tag-color", color);
    }
    cloud.replaceChildren(...tags);
  }
  let removeTags: (() => void) | undefined;
  let filter:
    | ReturnType<typeof import("../components/GlassControls").mountFilter>
    | undefined;
  let removePager: (() => void) | undefined;
  let covers = new AbortController();

  function releaseList() {
    covers.abort();
    removePager?.();
    removePager = undefined;
  }

  // Keep the same React Select and focused trigger while Swup replaces results.
  async function sync() {
    if (!glassEnabled || !motion.matches) {
      filter?.dispose();
      filter = undefined;
      removePager?.();
      removePager = undefined;
      removeTags?.();
      removeTags = undefined;
      return;
    }
    const pager = document.querySelector<HTMLElement>(
      "#list-pagination .pagination",
    );
    if (!filters && !pager && !cloud) return;
    const controls = await loadGlass(
      () => import("../components/GlassControls"),
    );
    if (!controls || signal.aborted || !motion.matches) return;
    const { mountFilter, mountPagination, mountTagCloud } = controls;
    if (cloud && !removeTags) removeTags = mountTagCloud(cloud);
    if (filters && !filter) filter = mountFilter(filters, navigate);
    if (pager?.isConnected && !removePager)
      removePager = mountPagination(pager);
  }
  signal.addEventListener(
    "abort",
    () => {
      releaseList();
      removeTags?.();
      filter?.dispose();
    },
    { once: true },
  );
  motion.addEventListener("change", sync, { signal });
  watchCovers(covers.signal);

  const sidebar = document.querySelector<HTMLElement>(".home-sidebar");
  if (sidebar) {
    const updateOffset = () => {
      const height = sidebar.offsetHeight;
      // A long sidebar scrolls with the feed until the bottom clears the viewport.
      if (height)
        sidebar.style.top = Math.min(98, innerHeight - height - 22) + "px";
    };
    const observer = new ResizeObserver(updateOffset);
    observer.observe(sidebar);
    window.addEventListener("resize", updateOffset, { signal });
    signal.addEventListener("abort", () => observer.disconnect(), {
      once: true,
    });
  }
  return {
    // Keep server links interactive while the incoming page is animating.
    enhance: () => void sync(),
    dispose: () => lifecycle.abort(),
    releaseList,
    updateList(next: Document) {
      const choices = next.querySelector("#swup .filters details");
      if (filters && choices) {
        filters.querySelector("details")?.replaceWith(choices.cloneNode(true));
      }
      covers = new AbortController();
      watchCovers(covers.signal);
      filter?.render();
    },
  };
}
