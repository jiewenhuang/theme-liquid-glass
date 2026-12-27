import {
  glassEnabled,
  loadGlass,
  motion,
  toggleTheme,
  warmTheme,
} from "./theme";
const mast = document.querySelector<HTMLElement>(".mast")!;
const nav = mast.querySelector<HTMLElement>(".primary")!;
const button = mast.querySelector<HTMLButtonElement>(".mobile-toggle")!;
const desktop = matchMedia("(min-width: 64rem)");
let popup:
  | ReturnType<typeof import("../components/MoreMenu").mountMoreMenu>
  | undefined;

const actions = mast.querySelector<HTMLElement>(".actions")!;
actions.addEventListener("pointerenter", warmTheme, { once: true });
actions.addEventListener("focusin", warmTheme, { once: true });
actions.addEventListener("click", (event) => {
  if (!(event.target instanceof Element)) return;
  const toggle = event.target.closest<HTMLElement>("[data-mode]");
  if (toggle) void toggleTheme(toggle);
});

export function closeMenu() {
  popup?.close();
  button.setAttribute("aria-expanded", "false");
  mast
    .querySelectorAll("details[open]")
    .forEach((el) => el.removeAttribute("open"));
}
nav.addEventListener("click", (event) => {
  if (event.target instanceof Element && event.target.closest("a")) closeMenu();
});
button.addEventListener("click", () => {
  if (button.ariaExpanded === "true") closeMenu();
  else {
    button.setAttribute("aria-expanded", "true");
    // WebKit leaves focus on the page after a pointer click. Start Tab
    // navigation at the toggle so the next stop is the first menu link.
    button.focus({ preventScroll: true });
  }
});
mast.dataset.navReady = "";
document.documentElement.classList.add("js");
document.addEventListener("pointerdown", (e) => {
  if (!mast.contains(e.target as Node)) closeMenu();
});
mast.addEventListener("focusout", (e) => {
  if (e.relatedTarget && !mast.contains(e.relatedTarget as Node)) closeMenu();
});
document.addEventListener("keydown", (e) => {
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const active = mast.querySelector<HTMLDetailsElement>("details[open]");
  if (active) {
    active.open = false;
    active.querySelector("summary")?.focus();
  } else if (button.ariaExpanded === "true") {
    closeMenu();
    button.focus();
  }
});
nav.addEventListener(
  "toggle",
  (e) => {
    const current = e.target;
    if (!(current instanceof HTMLDetailsElement) || !current.open) return;
    for (const detail of nav.querySelectorAll("details[open]")) {
      if (!detail.contains(current)) detail.removeAttribute("open");
    }
  },
  true,
);

const entries = Array.from(
  nav.querySelectorAll<HTMLElement>(":scope > .menu-entry, :scope > a"),
);
const more = nav.querySelector<HTMLElement>(".more")!;
let arrangement = 0;
async function arrange() {
  const current = ++arrangement;
  popup?.dispose();
  popup = undefined;
  closeMenu();
  const overflow = desktop.matches && entries.length > 5;
  more.hidden = !overflow;
  for (const entry of entries.slice(4)) {
    if (overflow)
      more.querySelector(":scope > details > .dropdown")!.append(entry);
    else nav.insertBefore(entry, more);
  }
  if (!overflow) return;
  const [menu, glass] = await Promise.all([
    import("../components/MoreMenu").catch(() => undefined),
    loadGlass(() => import("../components/liquid-glass/glass-popup")),
  ]);
  if (current === arrangement) popup = menu?.mountMoreMenu(more, glass);
}
void arrange();
desktop.addEventListener("change", arrange);
motion.addEventListener("change", arrange);

export function refreshNavigation() {
  closeMenu();
  mast.classList.remove("tucked");
  nav
    .querySelectorAll("[aria-current]")
    .forEach((link) => link.removeAttribute("aria-current"));
  const here = location.pathname.replace(/\/$/, "") || "/";
  let section: HTMLAnchorElement | undefined;
  for (const link of nav.querySelectorAll<HTMLAnchorElement>("a[href]")) {
    if (link.origin !== location.origin || link.hash) continue;
    const path = link.pathname.replace(/\/$/, "") || "/";
    if (path === here || (path === "/" && document.querySelector(".home"))) {
      link.setAttribute("aria-current", "page");
      return;
    }
    if (
      path !== "/" &&
      here.startsWith(path + "/") &&
      (!section || path.length > section.pathname.length)
    )
      section = link;
  }
  section?.setAttribute("aria-current", "location");
}
refreshNavigation();

let previous = window.scrollY;
window.addEventListener(
  "scroll",
  () => {
    const top = Math.max(0, window.scrollY);
    if (top > 96 && Math.abs(top - previous) < 10) return;
    mast.classList.toggle(
      "tucked",
      top > 96 &&
        top > previous &&
        !mast.matches(":focus-within") &&
        !mast.querySelector(
          "details[open], .more-trigger[aria-expanded=true], .reader-toggle[aria-expanded=true]",
        ) &&
        button.ariaExpanded !== "true",
    );
    previous = top;
  },
  { passive: true },
);

// Keep the links, accessible names and focus order in the Halo response.
if (glassEnabled) {
  let dispose: (() => void) | undefined;
  const sync = async () => {
    dispose?.();
    dispose = undefined;
    if (!motion.matches) return;
    const components = await loadGlass(() =>
      Promise.all([
        import("../components/MenuLens"),
        import("../components/GlassControls"),
      ]),
    );
    if (!components || !motion.matches || dispose) return;
    const [{ mountGlass }, { mountActions, mountFooterTools }] = components;
    const removeGlass = mountGlass(
      mast,
      nav,
      entries
        .filter((entry) => entry.parentElement === nav)
        .concat(more.hidden ? [] : [more]),
      desktop.matches,
    );
    const removeActions = mountActions(actions);
    const tools = document.querySelector<HTMLElement>(".credits .footer-tools");
    const removeFooter = tools && mountFooterTools(tools);
    dispose = () => {
      removeFooter?.();
      removeActions();
      removeGlass();
    };
  };
  motion.addEventListener("change", sync);
  desktop.addEventListener("change", sync);
  void sync();
}
