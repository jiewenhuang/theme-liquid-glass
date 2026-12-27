import { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { flushSync } from "react-dom";
import Document from "~icons/mingcute/document-line";
import Category from "~icons/mingcute/folder-2-line";
import Tag from "~icons/mingcute/hashtag-line";
import Close from "~icons/mingcute/close-line";
import { GlassButton } from "./liquid-glass/glass-button";
import {
  GlassSearch,
  type GlassSearchItem,
  type GlassSearchLayer,
} from "./liquid-glass/glass-search";
import { loadTerms, searchContent } from "../scripts/search";
import { glassEnabled, motion } from "../scripts/theme";

type Props = {
  dialog: HTMLDialogElement;
  navigate: (url: string) => void;
};

function SiteSearch({ dialog, navigate }: Props) {
  const labels = dialog.dataset;
  const label = dialog.getAttribute("aria-label")!;
  const glass = glassEnabled && motion.matches;
  const [catalog, setCatalog] = useState<
    Partial<Record<"categories" | "tags", GlassSearchItem[]>>
  >({});
  const [failed, setFailed] = useState(false);
  const [layer, setLayer] = useState<string | null>(null);
  useEffect(() => {
    // Mobile keyboards can cover part of 100dvh without resizing the layout.
    const viewport = window.visualViewport;
    if (!viewport) return;
    const resize = () => {
      dialog.style.setProperty("--search-height", viewport.height + "px");
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, [dialog]);
  useEffect(() => {
    const abort = new AbortController();
    for (const kind of ["categories", "tags"] as const) {
      loadTerms(kind, abort.signal).then(
        (items) => setCatalog((prev) => ({ ...prev, [kind]: items })),
        () => {
          if (!abort.signal.aborted)
            setCatalog((prev) => ({ ...prev, [kind]: [] }));
        },
      );
    }
    return () => abort.abort();
  }, []);
  const layers: GlassSearchLayer[] = [
    {
      value: "content",
      label: labels.content!,
      icon: <Document />,
      async search(query, signal) {
        setFailed(false);
        try {
          return await searchContent(query, signal);
        } catch {
          if (!signal.aborted) setFailed(true);
          return [];
        }
      },
    },
    ...(catalog.categories?.length
      ? [
          {
            value: "categories",
            label: labels.categories!,
            icon: <Category />,
            items: catalog.categories,
          },
        ]
      : []),
    ...(catalog.tags?.length
      ? [
          {
            value: "tags",
            label: labels.tags!,
            icon: <Tag />,
            items: catalog.tags,
          },
        ]
      : []),
  ];
  return (
    <div
      className="site-search-row"
      data-opaque={!glass}
      onKeyDownCapture={(event) => {
        // Let the IME commit characters without selecting a result.
        if (event.nativeEvent.isComposing) {
          event.stopPropagation();
          return;
        }
        if (event.key !== "Escape") return;
        // GlassSearch handles clearing the query and leaving a layer itself.
        if (
          event.target instanceof HTMLInputElement &&
          (event.target.value || layer)
        )
          return;
        event.preventDefault();
        event.stopPropagation();
        dialog.close();
      }}
    >
      <GlassSearch
        className="site-search-field"
        label={label}
        placeholder={layer ? label : labels.placeholder}
        layers={layers}
        limit={40}
        arrive={glass}
        material={glass ? "clear" : "tinted"}
        empty={
          failed && (!layer || layer === "content")
            ? labels.failed
            : labels.empty
        }
        onLayerChange={setLayer}
        onAction={({ value }) => {
          dialog.close();
          if (value !== location.href) navigate(value);
        }}
      />
      <GlassButton
        className="site-search-close"
        size="lg"
        aria-label={labels.close}
        onClick={() => dialog.close()}
        material={glass ? "clear" : "tinted"}
      >
        <Close aria-hidden="true" />
      </GlassButton>
    </div>
  );
}

// A native modal keeps focus in the search field without a second glass panel.
// Mount only while open so the component cancels requests when dismissed.
export function mountSearch(
  dialog: HTMLDialogElement,
  navigate: Props["navigate"],
) {
  const root = createRoot(dialog);
  dialog.addEventListener("close", () => {
    if (!dialog.open) root.render(null);
  });
  return () => {
    flushSync(() =>
      root.render(<SiteSearch dialog={dialog} navigate={navigate} />),
    );
    dialog.showModal();
    dialog.querySelector("input")?.focus({ preventScroll: true });
  };
}
