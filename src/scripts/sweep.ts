// The kit wraps canvas text at spaces. Give it one text node per laid-out
// line for scripts without spaces, leaving the text and its styles intact.
function splitVisibleLines(content: Element) {
  const range = document.createRange();
  const splits = new Map<Text, number[]>();
  const walker = document.createTreeWalker(content, NodeFilter.SHOW_TEXT);
  for (
    let node = walker.nextNode() as Text | null;
    node;
    node = walker.nextNode() as Text | null
  ) {
    if (
      !/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u.test(
        node.data,
      ) ||
      node.parentElement?.closest(
        "script, style, textarea, [contenteditable], [data-glass-host]",
      )
    )
      continue;
    range.selectNodeContents(node);
    const bounds = range.getBoundingClientRect();
    if (bounds.bottom < 0 || bounds.top > innerHeight) continue;
    let start = 0;
    const breaks: number[] = [];
    for (const line of Array.from(range.getClientRects()).slice(1)) {
      if (line.top > innerHeight + line.height) break;
      if (line.bottom < 0 || !line.width) continue;
      // Find the first character on this line, using the browser's wrapping.
      let lo = start,
        hi = node.length;
      while (lo < hi) {
        const mid = (lo + hi) >>> 1;
        range.setStart(node, mid);
        range.setEnd(node, mid + 1);
        if (range.getBoundingClientRect().top < line.top - 1) lo = mid + 1;
        else hi = mid;
      }
      if (lo > start && lo < node.length) breaks.push(lo);
      start = lo;
    }
    if (breaks.length) splits.set(node, breaks);
  }
  // Group writes after all layout reads. Only touch the visible text.
  const fragments: [Text, Text][] = [];
  for (const [node, offsets] of splits) {
    for (const offset of offsets.reverse()) {
      fragments.push([node, node.splitText(offset)]);
    }
  }
  return () => {
    // Rejoin only our own fragments. Normalizing the parent can merge text
    // nodes owned by other controls or by embedded plugins.
    for (const [node, fragment] of fragments.reverse()) {
      if (node.nextSibling !== fragment) continue;
      node.appendData(fragment.data);
      fragment.remove();
    }
    fragments.length = 0;
  };
}

// Fixed elements are painted last in the kit's DOM snapshot. Pin the wallpaper
// to the same viewport coordinates as an ordinary negative-z layer until the
// kit freezes the image or cancels the pull on scroll/resize.
export function prepareGather(image: HTMLImageElement) {
  const wallpaper = image.parentElement!;
  // Never replace a remote wallpaper with an unreadable canvas texture.
  if (!image.naturalWidth || new URL(image.src).origin !== location.origin)
    return;
  const joinLines = Array.from(
    document.querySelectorAll("main, footer.credits"),
    splitVisibleLines,
  );
  const restore = () => {
    for (const join of joinLines) join();
    wallpaper.style.removeProperty("position");
    wallpaper.style.removeProperty("transform");
    window.removeEventListener("scroll", restore);
    window.removeEventListener("resize", restore);
  };
  wallpaper.style.position = "absolute";
  wallpaper.style.transform = `translateY(${window.scrollY}px)`;
  window.addEventListener("scroll", restore, { passive: true });
  window.addEventListener("resize", restore);
  return restore;
}
