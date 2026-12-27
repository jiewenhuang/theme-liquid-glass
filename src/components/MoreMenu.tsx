import { useState, type KeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
  createPopoverController,
} from "@ui-sdk/react/popover";
import Down from "~icons/mingcute/down-line";
import Moment from "~icons/mingcute/moment-line";
import Photo from "~icons/mingcute/pic-line";
import Link from "~icons/mingcute/link-2-line";
type Popup = typeof import("./liquid-glass/glass-popup");

const icons = new Map([
  ["/moments", Moment],
  ["/photos", Photo],
  ["/links", Link],
]);

// Retain native links and Tab order. Arrows are optional shortcuts within the list.
function move(event: KeyboardEvent<HTMLElement>) {
  if (!["ArrowUp", "ArrowDown", "Home", "End"].includes(event.key)) return;
  const links = Array.from(
    event.currentTarget.querySelectorAll<HTMLElement>("a[href], summary"),
  ).filter((link) => link.getClientRects().length);
  if (!links.length) return;
  event.preventDefault();
  const index = links.indexOf(document.activeElement as HTMLElement);
  const next =
    event.key === "Home"
      ? 0
      : event.key === "End"
        ? links.length - 1
        : index + (event.key === "ArrowUp" ? -1 : 1);
  links[(next + links.length) % links.length].focus();
}

export function mountMoreMenu(more: HTMLElement, glass?: Popup) {
  const usePopup = glass?.useGlassPopup ?? (() => null);
  const fallback = more.querySelector("details")!;
  const label = fallback.querySelector("summary span")!.textContent!;
  const list = fallback.querySelector<HTMLElement>(".dropdown")!;
  const controller = createPopoverController();
  const host = document.createElement("div");
  more.append(host);
  const root = createRoot(host);

  // Keep the actual Halo nodes, including targets, nested menus and aria-current.
  // The portal stays in the mast so Swup handles these links just like the others.
  const items = Array.from(list.children) as HTMLElement[];
  const symbols = items.map((item, index) => {
    const link = item.matches("a")
      ? (item as HTMLAnchorElement)
      : item.querySelector<HTMLAnchorElement>(":scope > a");
    if (!link || link.origin !== location.origin) return null;
    const Icon = icons.get(link.pathname.replace(/\/$/, ""));
    return Icon
      ? createPortal(
          <Icon aria-hidden="true" className="icon" />,
          link,
          String(index),
        )
      : null;
  });
  function attach(slot: HTMLDivElement | null) {
    if (!slot) return;
    slot.append(list);
    items.forEach((item, i) => {
      item.dataset.glassItem = "";
      item.style.setProperty("--glass-i", String(i));
    });
    return () => {
      fallback.append(list);
      items.forEach((item) => {
        delete item.dataset.glassItem;
        item.style.removeProperty("--glass-i");
      });
    };
  }

  function More() {
    const popup = usePopup({ tempo: "quick" });
    // At rest the trigger shares the navigation lens. Keep the popup's own
    // anchor only through the outward and return strokes of the glass.
    const [present, setPresent] = useState(false);
    return (
      <Popover
        controller={controller}
        openOnHover
        delay={110}
        closeDelay={160}
        onOpenChange={(open) => {
          if (open) setPresent(true);
        }}
        onOpenChangeComplete={(open) => {
          if (!open) setPresent(false);
        }}
      >
        <PopoverTrigger
          className="more-trigger"
          data-glass-host=""
          onKeyDown={(event) => {
            if (event.key !== "ArrowDown") return;
            event.preventDefault();
            if (event.currentTarget.ariaExpanded === "true")
              list.querySelector("a")?.focus();
            else event.currentTarget.click();
          }}
        >
          {glass && popup && present && (
            <glass.GlassPopupAnchor popup={popup} />
          )}
          <span>
            {label}
            <Down aria-hidden="true" className="icon" />
          </span>
        </PopoverTrigger>
        <PopoverContent
          container={more}
          align="start"
          alignOffset={12}
          sideOffset={12}
          aria-label={label}
          className="more-panel"
          data-glass-popup={glass ? "" : undefined}
          data-glass-skip=""
          onKeyDown={move}
        >
          {glass && popup && <glass.GlassPopupSurface popup={popup} />}
          <div data-glass-list="" ref={attach} />
          {symbols}
        </PopoverContent>
      </Popover>
    );
  }

  root.render(<More />);
  return {
    close: () => controller.close(),
    dispose() {
      root.unmount();
      host.remove();
    },
  };
}
