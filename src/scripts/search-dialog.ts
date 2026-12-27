import { closeMenu } from "./navigation";
import { glassEnabled, motion } from "./theme";

// The header and dialog live outside the region replaced by Swup.
export function initSearch(navigate: (url: string) => void) {
  const search = document.querySelector<HTMLDialogElement>("#site-search")!;
  const loadSearch = () => import("../components/SiteSearch");
  let open: (() => void) | undefined;
  let opening = false;
  const trigger = document.querySelector<HTMLButtonElement>(
    ".actions > [data-search]",
  )!;
  trigger.hidden = false;
  async function showSearch() {
    if (search.open || opening) return;
    opening = true;
    const mobile = document.querySelector<HTMLButtonElement>(
      ".mobile-toggle[aria-expanded=true]",
    );
    closeMenu();
    mobile?.focus({ preventScroll: true });
    try {
      open ??= (await loadSearch()).mountSearch(search, navigate);
      if (opening) open();
    } catch {
      if (!opening) return;
      const widget = (window as Window & { SearchWidget?: { open(): void } })
        .SearchWidget;
      if (search.dataset.widget === "true" && widget?.open) widget.open();
      else window.alert(search.dataset.failed);
    } finally {
      opening = false;
    }
  }
  const actions = trigger.parentElement!;
  const warm = (event: Event) => {
    if (
      !(event.target instanceof Element) ||
      !event.target.closest("[data-search]")
    )
      return;
    actions.removeEventListener("pointerover", warm);
    actions.removeEventListener("focusin", warm);
    if (glassEnabled && motion.matches) void loadSearch().catch(() => {});
  };
  actions.addEventListener("pointerover", warm);
  actions.addEventListener("focusin", warm);
  actions.addEventListener("click", (event) => {
    if (
      event.target instanceof Element &&
      event.target.closest("[data-search]")
    )
      void showSearch();
  });
  document.addEventListener("keydown", (event) => {
    if (
      event.defaultPrevented ||
      event.isComposing ||
      event.repeat ||
      event.shiftKey ||
      event.altKey ||
      !(event.ctrlKey || event.metaKey) ||
      event.key.toLowerCase() !== "k"
    )
      return;
    if (
      !search.open &&
      event
        .composedPath()
        .some(
          (target) =>
            target instanceof HTMLElement &&
            (target.isContentEditable ||
              target.matches("textarea,input,[role=textbox]")),
        )
    )
      return;
    event.preventDefault();
    if (search.open) search.close();
    else void showSearch();
  });
  search.addEventListener("click", (event) => {
    if (event.target === search) search.close();
  });

  return {
    open: showSearch,
    close() {
      opening = false;
      if (search.open) search.close();
    },
  };
}
