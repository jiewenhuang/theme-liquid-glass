import { createRoot } from "react-dom/client";
import Search from "~icons/mingcute/search-line";
import User from "~icons/mingcute/user-3-line";
import Moon from "~icons/mingcute/moon-line";
import Sun from "~icons/mingcute/sun-line";
import ArrowLeft from "~icons/mingcute/arrow-left-line";
import ArrowRight from "~icons/mingcute/arrow-right-line";
import ArrowUp from "~icons/mingcute/arrow-up-line";
import Rss from "~icons/mingcute/rss-2-line";
import { GlassLayer } from "./liquid-glass/glass-layer";
import { GlassButton } from "./liquid-glass/glass-button";
import {
  GlassButtonGroup,
  GlassButtonGroupItem,
} from "./liquid-glass/glass-button-group";
import { GlassSelect } from "./liquid-glass/glass-select";
import { customWallpaper } from "../scripts/theme";

function island(parent: HTMLElement) {
  const host = document.createElement("div");
  host.className = "glass-control";
  parent.append(host);
  const root = createRoot(host);
  return {
    root,
    dispose() {
      root.unmount();
      host.remove();
    },
  };
}

// Use Halo's actual pagination URLs, including the first page and filtered feeds.
export function mountPagination(pager: HTMLElement) {
  const cleanups = Array.from(
    pager.querySelectorAll<HTMLElement>(".page-turn"),
    (slot, index) => {
      const original = slot.firstElementChild!;
      const label = original.textContent;
      const root = createRoot(slot);
      root.render(
        <GlassButton
          asChild
          material="clear"
          surface="liquid"
          tint={customWallpaper ? 0.72 : 0.14}
          size="md"
          icon={
            index === 0 ? (
              <ArrowLeft aria-hidden="true" />
            ) : (
              <ArrowRight aria-hidden="true" />
            )
          }
          iconPosition={index === 0 ? "start" : "end"}
        >
          {original instanceof HTMLAnchorElement ? (
            <a rel={original.rel} href={original.getAttribute("href")!}>
              {label}
            </a>
          ) : (
            <button type="button" disabled>
              {label}
            </button>
          )}
        </GlassButton>,
      );
      return () => {
        root.unmount();
        slot.replaceChildren(original);
      };
    },
  );
  return () => cleanups.forEach((dispose) => dispose());
}

// Halo owns permissions, localization and plugin availability. Keep its controls
// intact until the enhanced toolbar is ready and whenever effects are off.
export function mountActions(actions: HTMLElement) {
  const search = actions.querySelector<HTMLButtonElement>(
    ":scope > [data-search]",
  );
  const mode = actions.querySelector<HTMLButtonElement>(
    ":scope > [data-mode]",
  )!;
  const account = actions.querySelector<HTMLAnchorElement>(":scope > a");
  const { root, dispose } = island(actions);
  function render() {
    root.render(
      <GlassButtonGroup
        aria-label={actions.getAttribute("aria-label")!}
        size="md"
        className="action-group"
        material="clear"
        surface="liquid"
        tint={customWallpaper ? 0.72 : 0.08}
      >
        {search && !search.hidden && (
          <GlassButtonGroupItem
            data-search=""
            aria-haspopup="dialog"
            aria-keyshortcuts="Meta+k Control+k"
            aria-controls="site-search"
            aria-label={search.getAttribute("aria-label")!}
          >
            <Search aria-hidden="true" />
          </GlassButtonGroupItem>
        )}
        <GlassButtonGroupItem
          data-mode=""
          aria-label={mode.getAttribute("aria-label")!}
        >
          <Moon className="icon" aria-hidden="true" />
          <Sun className="icon" aria-hidden="true" />
        </GlassButtonGroupItem>
        {account && (
          <GlassButtonGroupItem asChild>
            <a
              href={account.href}
              data-no-swup=""
              aria-label={account.getAttribute("aria-label")!}
            >
              <User aria-hidden="true" />
            </a>
          </GlassButtonGroupItem>
        )}
      </GlassButtonGroup>,
    );
  }
  const observer = new MutationObserver(render);
  if (search) observer.observe(search, { attributeFilter: ["hidden"] });
  render();
  return () => {
    observer.disconnect();
    dispose();
  };
}

// A lone link needs no toolbar. Keep the #top fragment relative across Swup visits.
export function mountFooterTools(tools: HTMLElement) {
  const links = Array.from(tools.querySelectorAll("a"));
  const root = createRoot(tools);
  const items = links.map((link) => {
    const feed = link.type === "application/rss+xml";
    return (
      <a
        key={link.href}
        href={link.getAttribute("href")!}
        title={link.title}
        aria-label={link.getAttribute("aria-label")!}
        data-no-swup={link.dataset.noSwup}
        type={link.type || undefined}
      >
        {feed ? <Rss aria-hidden="true" /> : <ArrowUp aria-hidden="true" />}
      </a>
    );
  });
  const glass = {
    size: "md",
    surface: "liquid",
    tint: customWallpaper ? 0.68 : 0.34,
  } as const;
  root.render(
    items.length === 1 ? (
      <GlassButton asChild {...glass} className="w-10 !px-0">
        {items[0]}
      </GlassButton>
    ) : (
      <GlassButtonGroup
        {...glass}
        aria-label={tools.dataset.label}
        className="action-group"
      >
        {items.map((item) => (
          <GlassButtonGroupItem asChild key={item.key}>
            {item}
          </GlassButtonGroupItem>
        ))}
      </GlassButtonGroup>
    ),
  );
  return () => {
    root.unmount();
    tools.replaceChildren(...links);
  };
}

export function mountFilter(
  filters: HTMLElement,
  navigate: (url: string) => void,
) {
  const { root, dispose } = island(filters);
  function render() {
    const links = Array.from(
      filters.querySelectorAll<HTMLAnchorElement>(".filter-list a"),
    );
    if (links.length < 2) {
      root.render(null);
      return;
    }
    // The SDK derives the trigger label from the option's textContent.
    // Keep post counts as supplementary information in the list.
    const options = links.map((link) => {
      const [title, count] = link.querySelectorAll("span");
      return {
        value: link.getAttribute("href")!,
        label: (
          <span className="category-option" data-count={count?.textContent}>
            <span>{(title ?? link).textContent}</span>
          </span>
        ),
      };
    });
    const selected = links.findIndex((link) =>
      link.hasAttribute("aria-current"),
    );
    root.render(
      <GlassSelect
        key={document.documentElement.dataset.theme}
        label={
          <span className="sr-only">{filters.getAttribute("aria-label")}</span>
        }
        options={options}
        value={options[selected]?.value ?? null}
        placeholder={
          filters.querySelector("summary span")?.textContent ?? undefined
        }
        tempo="quick"
        className="category-select"
        onValueChange={(url) => {
          if (url && url !== options[selected]?.value) navigate(url);
        }}
      />,
    );
  }
  render();
  // A closed popup may still hold the pre-Sweep surface. Recreate it only
  // on a mode change, keeping the focused Select across Swup list visits.
  const mode = new MutationObserver(() => {
    const trigger = filters.querySelector(".category-select button");
    if (!trigger?.matches(':focus, [aria-expanded="true"]')) render();
  });
  mode.observe(document.documentElement, { attributeFilter: ["data-theme"] });
  return {
    render,
    dispose() {
      mode.disconnect();
      dispose();
    },
  };
}

// Refract only the active tag. Keep Halo's links, labels and tab order intact
// and avoid a separate WebGL snapshot for every tag on the page.
export function mountTagCloud(cloud: HTMLElement) {
  const controller = new AbortController();
  const face = document.createElement("span");
  face.className = "tag-face";
  face.setAttribute("aria-hidden", "true");
  face.dataset.glassHost = "";
  const root = createRoot(face);
  let timer = 0;
  function update() {
    const link =
      cloud.querySelector(".tag-link:focus-visible") ??
      cloud.querySelector(".tag-link:hover");
    if (face.parentElement === link) return;
    if (!link) {
      root.render(null);
      face.remove();
      return;
    }
    link.prepend(face);
    root.render(
      <GlassLayer
        key={link.getAttribute("href")}
        surface="liquid"
        trigger=".tag-link"
        except=".tag-index"
        tint={customWallpaper ? 0.68 : 0.24}
      />,
    );
  }
  function schedule(event: Event) {
    // CSS highlights immediately. Avoid starting a renderer for every tag
    // the pointer crosses on its way to the intended link.
    clearTimeout(timer);
    timer = window.setTimeout(update, event.type === "pointerover" ? 60 : 0);
  }
  for (const event of ["pointerover", "pointerout", "focusin", "focusout"]) {
    cloud.addEventListener(event, schedule, { signal: controller.signal });
  }
  update();
  return () => {
    controller.abort();
    clearTimeout(timer);
    root.unmount();
    face.remove();
  };
}
