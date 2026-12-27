import { loadGlass, motion } from "./theme";

export type Section = { target: HTMLElement; title: string; depth: number };

function sections(body: HTMLElement) {
  const result: Section[] = [];
  const levels: number[] = [];
  for (const target of body.querySelectorAll<HTMLElement>(
    "h1,h2,h3,h4,h5,h6",
  )) {
    const title = target.textContent.trim();
    if (!title || target.closest("[hidden], [aria-hidden=true], [data-no-toc]"))
      continue;
    // Keep Halo's own permalinks. A repeated or missing ID needs a unique link.
    if (!target.id || document.getElementById(target.id) !== target) {
      const base = "section-" + (result.length + 1);
      let id = base,
        n = 1;
      while (document.getElementById(id)) id = base + "-" + ++n;
      target.id = id;
    }
    const level = Number(target.tagName[1]);
    while (levels.length && levels[levels.length - 1] >= level) levels.pop();
    result.push({ target, title, depth: levels.length });
    levels.push(level);
  }
  return result;
}

function trackProgress(body: HTMLElement, signal: AbortSignal) {
  const bar = document.createElement("div");
  bar.className = "reading-progress";
  bar.setAttribute("aria-hidden", "true");
  document.body.append(bar);
  function progress() {
    const end = scrollY + body.getBoundingClientRect().bottom - innerHeight;
    const ratio = Math.min(1, Math.max(0, scrollY / Math.max(1, end)));
    bar.style.transform = "scaleX(" + ratio + ")";
  }
  const observer = new ResizeObserver(progress);
  observer.observe(body.parentElement!);
  window.addEventListener("scroll", progress, { passive: true, signal });
  window.addEventListener("resize", progress, { signal });
  signal.addEventListener(
    "abort",
    () => {
      observer.disconnect();
      bar.remove();
    },
    { once: true },
  );
}

export function initArticle(signal: AbortSignal) {
  const post = document.querySelector<HTMLElement>("#swup .reading");
  if (!post) return;
  const body = post.querySelector<HTMLElement>(".halo-content")!;
  for (const image of post.querySelectorAll<HTMLImageElement>(
    ".story-hero img, .author-mark img",
  )) {
    const hide = () => {
      if (image.parentElement?.matches(".story-hero"))
        image.parentElement.hidden = true;
      else image.hidden = true;
    };
    if (image.complete && !image.naturalWidth) hide();
    else image.addEventListener("error", hide, { signal, once: true });
  }
  trackProgress(body, signal);
  const text = body.innerText;
  const cjk =
    /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/gu;
  const characters = text.match(cjk)?.length ?? 0;
  const words = text.replace(cjk, " ").match(/[\p{L}\p{N}]+/gu)?.length ?? 0;
  if (characters || words) {
    const duration = post.querySelector<HTMLElement>(".reading-time")!;
    const value = duration.querySelector("span")!;
    const minutes = Math.ceil(characters / 350 + words / 220);
    value.textContent = value.textContent.replace("%d", String(minutes));
    duration.hidden = false;
  }
  const items = sections(body);
  const comments = post.querySelector<HTMLElement>(":scope > .story-comments");
  if (comments && !comments.querySelector(":scope > :not(h2)"))
    comments.remove();

  // Swup may already have attempted to resolve a link to a generated ID.
  if (
    location.hash &&
    items.some(
      ({ target }) =>
        "#" + encodeURIComponent(target.id) === location.hash &&
        target.id.startsWith("section-"),
    )
  ) {
    document
      .getElementById(location.hash.slice(1))
      ?.scrollIntoView({ behavior: "instant" });
  }
  const labels = post.querySelector<HTMLElement>(
    ":scope > [data-reader-tools]",
  )!.dataset;
  void import("../components/ArticleTools")
    .catch(() => undefined)
    .then((tools) => {
      if (!tools || signal.aborted) return;
      const control = tools.mountTools({
        items,
        comments: comments?.isConnected ? comments : null,
        title: post.querySelector("h1")!.textContent,
        url: new URL(labels.permalink!, location.href).href,
        labels,
      });
      const render = async () => {
        const glass = await loadGlass(
          () => import("../components/ArticleGlass"),
        );
        if (!signal.aborted) control.render(motion.matches ? glass : undefined);
      };
      void render();
      motion.addEventListener("change", render, { signal });
      signal.addEventListener("abort", control.dispose, { once: true });
    });
}
