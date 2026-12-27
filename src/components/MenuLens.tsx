import { createRoot } from "react-dom/client";
import { GlassLens } from "./liquid-glass/glass-lens";
import { GlassLayer, followGlass } from "./liquid-glass/glass-layer";
import { customWallpaper } from "../scripts/theme";

function mountFace(
  host: HTMLElement,
  trigger: string,
  surface: "clear" | "hybrid",
) {
  const face = document.createElement("span");
  face.className = "glass-face";
  face.setAttribute("aria-hidden", "true");
  face.dataset.glassHost = "";
  host.prepend(face);
  const root = createRoot(face);
  root.render(
    <GlassLayer
      material="clear"
      trigger={trigger}
      surface={customWallpaper ? "liquid" : surface}
      tint={customWallpaper ? 0.72 : undefined}
      swell={false}
      except=".mast"
    />,
  );
  return () => {
    root.unmount();
    face.remove();
  };
}

export function mountGlass(
  mast: HTMLElement,
  nav: HTMLElement,
  entries: HTMLElement[],
  desktop: boolean,
) {
  // The fixed header keeps sliding after the last scroll event. Track its
  // transform until it settles so the lenses don't retain an offscreen sample.
  const followHeader = (event: TransitionEvent) => {
    if (
      (event.target === mast && event.propertyName === "transform") ||
      (event.target instanceof Element &&
        event.target.matches(".mast-panel") &&
        event.propertyName === "grid-template-rows")
    )
      followGlass(mast);
  };
  mast.addEventListener("transitionrun", followHeader);
  // An expanded mobile menu needs more contrast over the article behind it.
  const cleanup = desktop
    ? [".brand", ".primary"].map((selector) =>
        mountFace(
          mast.querySelector<HTMLElement>(selector)!,
          selector,
          "clear",
        ),
      )
    : [mountFace(mast, ".mast", "hybrid")];
  if (desktop && entries.length > 1) cleanup.push(mountLens(nav, entries));
  return () => {
    mast.removeEventListener("transitionrun", followHeader);
    cleanup.forEach((dispose) => dispose());
  };
}

// Only the decoration belongs to React. It follows the measured Halo links,
// including variable-width menu titles, without taking pointer or key events.
function mountLens(nav: HTMLElement, entries: HTMLElement[]) {
  const host = document.createElement("div");
  host.className = "lens-host";
  host.setAttribute("aria-hidden", "true");
  host.inert = true;
  host.dataset.glassHost = "";
  nav.prepend(host);
  const root = createRoot(host);
  const active = () => {
    const open = entries.findIndex((entry) =>
      entry.querySelector("details[open], .more-trigger[aria-expanded=true]"),
    );
    if (open >= 0) return open;
    return entries.findIndex(
      (entry) =>
        entry.matches("[aria-current]") ||
        entry.querySelector("[aria-current]"),
    );
  };
  let selected = active();
  function render() {
    root.render(
      <>
        <GlassLens
          value={selected < 0 ? null : selected}
          orientation="horizontal"
        />
        {entries.map((entry, i) => (
          <span
            key={i}
            role="radio"
            aria-checked={i === selected}
            style={{
              position: "absolute",
              top: entry.offsetTop,
              left: entry.offsetLeft,
              width: entry.offsetWidth,
              height: entry.offsetHeight,
            }}
          >
            {i === selected && (
              <span data-glass-highlight="" className="menu-highlight" />
            )}
          </span>
        ))}
      </>,
    );
  }
  const select = (index: number) => {
    if (index === selected) return;
    selected = index;
    render();
  };
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const observer = new ResizeObserver(render);
  observer.observe(nav);
  const current = new MutationObserver(() => {
    const hovered = entries.findIndex((entry) => entry.matches(":hover"));
    select(hovered < 0 ? active() : hovered);
  });
  current.observe(nav, {
    subtree: true,
    attributeFilter: ["aria-current", "aria-expanded", "open"],
  });
  entries.forEach((el, index) => {
    observer.observe(el);
    el.addEventListener("pointerenter", () => select(index), options);
    el.addEventListener("focusin", () => select(index), options);
  });
  nav.addEventListener("pointerleave", () => select(active()), options);
  nav.addEventListener(
    "focusout",
    (event) => {
      if (!(
        event.relatedTarget instanceof Node && nav.contains(event.relatedTarget)
      )) {
        select(active());
      }
    },
    options,
  );
  render();
  return () => {
    controller.abort();
    observer.disconnect();
    current.disconnect();
    root.unmount();
    host.remove();
  };
}
