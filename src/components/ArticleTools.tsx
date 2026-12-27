import { useEffect, useRef, useState, type ReactElement } from "react";
import { createRoot } from "react-dom/client";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { QRCodeSVG } from "qrcode.react";
import ListOrdered from "~icons/mingcute/list-ordered-line";
import Close from "~icons/mingcute/close-line";
import Comment from "~icons/mingcute/comment-line";
import Share from "~icons/mingcute/share-2-line";
import Top from "~icons/mingcute/arrow-up-line";
import Link from "~icons/mingcute/link-line";
import Check from "~icons/mingcute/check-line";
import More from "~icons/mingcute/more-1-line";
import type { Section } from "../scripts/article";
import { motion } from "../scripts/theme";

type ArticleGlass = typeof import("./ArticleGlass");

type Article = {
  title: string;
  url: string;
  items: Section[];
  comments: HTMLElement | null;
  labels: DOMStringMap;
};
type Panel = "outline" | "share";

function currentSection(items: Section[]) {
  // When the last headings can't reach the top, prefer the selected link.
  if (scrollY + innerHeight >= document.documentElement.scrollHeight - 1) {
    const selected = items.findIndex(
      ({ target }) =>
        "#" + encodeURIComponent(target.id) === location.hash &&
        target.getBoundingClientRect().top >= 95,
    );
    return selected < 0 ? items.length - 1 : selected;
  }
  const marker = Math.max(105, innerHeight * 0.22);
  for (let i = items.length - 1; i >= 0; i--) {
    if (items[i].target.getBoundingClientRect().top <= marker) return i;
  }
  return 0;
}

function jump(target: HTMLElement) {
  history.replaceState(history.state, "", "#" + encodeURIComponent(target.id));
  if (!target.hasAttribute("tabindex")) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  target.scrollIntoView({
    block: "start",
    behavior: motion.matches ? "smooth" : "instant",
  });
}

function Outline({
  items,
  glass,
  onJump,
}: {
  items: Section[];
  glass: ArticleGlass | undefined;
  onJump: (target: HTMLElement) => void;
}) {
  const [active, setActive] = useState(() => currentSection(items));
  const list = useRef<HTMLDivElement>(null);
  const Item = glass?.GlassDropdownMenuItem ?? MenuItem;
  useEffect(() => {
    const update = () => setActive(currentSection(items));
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [items]);
  useEffect(() => {
    const menu = list.current;
    const item = menu?.children[active] as HTMLElement | undefined;
    if (menu && item)
      menu.scrollTop =
        item.offsetTop - (menu.clientHeight - item.offsetHeight) / 2;
  }, [active]);
  return (
    <div className="outline-links" ref={list}>
      {items.map(({ target, title, depth }, index) => (
        <Item
          key={target.id}
          label={title}
          aria-current={index === active ? "location" : undefined}
          style={{ paddingInlineStart: 12 + depth * 14 }}
          onSelect={() => onJump(target)}
        >
          <span aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
          {title}
        </Item>
      ))}
    </div>
  );
}

function ShareOptions({
  article,
  glass,
}: {
  article: Article;
  glass: ArticleGlass | undefined;
}) {
  const { url, title, labels } = article;
  const Item = glass?.GlassDropdownMenuItem ?? MenuItem;
  const [status, setStatus] = useState<"ready" | "copied" | "manual">("ready");
  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("manual");
    }
  }
  async function share() {
    try {
      await navigator.share({ url, title });
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError"))
        await copy();
    }
  }

  return (
    <div className="share-links">
      <figure>
        <QRCodeSVG
          value={url}
          size={140}
          marginSize={4}
          aria-label={labels.qr}
        />
        <figcaption>{labels.qr}</figcaption>
      </figure>
      <Item closeOnSelect={false} onSelect={copy}>
        {status === "copied" ? (
          <Check aria-hidden="true" />
        ) : (
          <Link aria-hidden="true" />
        )}
        <span aria-live="polite">
          {status === "copied" ? labels.copied : labels.copy}
        </span>
      </Item>
      {status === "manual" && (
        <input
          readOnly
          aria-label={labels.copy}
          value={url}
          onFocus={(event) => event.currentTarget.select()}
        />
      )}
      {typeof navigator.share === "function" && (
        <Item closeOnSelect={false} onSelect={share}>
          <Share aria-hidden="true" />
          {labels.native}
        </Item>
      )}
    </div>
  );
}

function ArticleTools({
  article,
  glass,
  mobile,
}: {
  article: Article;
  glass: ArticleGlass | undefined;
  mobile: boolean;
}) {
  const { labels, items, comments } = article;
  const [expanded, setExpanded] = useState(false);
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState<Panel>("outline");
  const [atTop, setAtTop] = useState(() => window.scrollY < 8);
  const toggle = useRef<HTMLButtonElement>(null);
  const destination = useRef<HTMLElement | null>(null);
  const Root = glass?.GlassDropdownMenu ?? Menu;
  const Group = glass?.GlassButtonGroup ?? Toolbar;
  const Action = glass?.GlassButtonGroupItem ?? ToolbarButton;
  const Content = glass?.GlassDropdownMenuContent ?? MenuContent;
  const title = panel === "outline" ? labels.label : labels.share;

  useEffect(() => {
    const update = () => setAtTop(window.scrollY < 8);
    window.addEventListener("scroll", update, { passive: true });
    return () => window.removeEventListener("scroll", update);
  }, []);

  useEffect(() => {
    if (!mobile || !expanded || open) return;
    function outside(event: Event) {
      if (
        event.target instanceof Element &&
        !event.target.closest(".reader-dock,.reader-pop")
      )
        setExpanded(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setExpanded(false);
        toggle.current?.focus();
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [mobile, expanded, open]);

  function trigger(payload: Panel, child: ReactElement) {
    return glass ? (
      <glass.GlassDropdownMenuTrigger asChild payload={payload}>
        {child}
      </glass.GlassDropdownMenuTrigger>
    ) : (
      <MenuTrigger payload={payload} render={child} />
    );
  }
  function visit(target: HTMLElement) {
    setExpanded(false);
    jump(target);
  }
  // Keep the anchor mounted until the glass has settled back into the group.
  // The mobile toolbar can then close without covering the destination.
  function afterMenu(isOpen: boolean) {
    if (isOpen || !destination.current) return;
    const target = destination.current;
    destination.current = null;
    visit(target);
  }
  const count = Number(comments?.dataset.count);
  return (
    <>
      {mobile && (
        <button
          type="button"
          aria-label={labels.tools}
          aria-expanded={expanded}
          aria-controls={expanded ? "reader-tools" : undefined}
          ref={toggle}
          className="reader-toggle"
          onClick={() => {
            const menu = document.querySelector<HTMLButtonElement>(
              ".mobile-toggle[aria-expanded=true]",
            );
            menu?.click();
            setOpen(false);
            setExpanded(!expanded);
          }}
        >
          {expanded ? (
            <Close aria-hidden="true" />
          ) : (
            <More aria-hidden="true" />
          )}
        </button>
      )}
      {(!mobile || expanded) && (
        <Root
          open={open}
          onOpenChange={setOpen}
          onOpenChangeComplete={afterMenu}
          onPayloadChange={(payload) =>
            setPanel(payload === "share" ? "share" : "outline")
          }
          {...(glass && {
            over: mobile ? ("edge" as const) : ("center" as const),
            from: "bottom" as const,
          })}
        >
          <Group
            id="reader-tools"
            className="reader-tools"
            aria-label={labels.tools}
            orientation={mobile ? "horizontal" : "vertical"}
            {...(glass && { size: "lg" as const, material: "clear" as const })}
          >
            {items.length > 0 &&
              trigger(
                "outline",
                <Action aria-label={labels.label}>
                  <ListOrdered aria-hidden="true" />
                </Action>,
              )}
            {comments && (
              <Action
                aria-label={labels.comments}
                onClick={() => visit(comments)}
              >
                <Comment aria-hidden="true" />
                {count > 0 && (
                  <span className="reader-count">
                    {count > 99 ? "99+" : count}
                  </span>
                )}
              </Action>
            )}
            {trigger(
              "share",
              <Action aria-label={labels.share}>
                <Share aria-hidden="true" />
              </Action>,
            )}
            <Action
              aria-label={labels.top}
              data-muted={atTop}
              onClick={() => visit(document.body)}
            >
              <Top aria-hidden="true" />
            </Action>
          </Group>
          <Content
            className="reader-pop"
            aria-label={title}
            anchor="#reader-tools"
            align="center"
            side={glass || mobile ? "bottom" : "left"}
            collisionPadding={12}
          >
            <div className="reader-head">
              <strong>{title}</strong>
              <button
                type="button"
                aria-label={labels.close}
                onClick={() => setOpen(false)}
              >
                <Close aria-hidden="true" />
              </button>
            </div>
            {panel === "outline" ? (
              <Outline
                items={items}
                glass={glass}
                onJump={(target) => {
                  if (mobile) destination.current = target;
                  else jump(target);
                }}
              />
            ) : (
              <ShareOptions article={article} glass={glass} />
            )}
          </Content>
        </Root>
      )}
    </>
  );
}

export function mountTools(article: Article) {
  const host = document.createElement("div");
  host.className = "reader-dock";
  const root = createRoot(host);
  const desktop = matchMedia("(min-width: 64rem)");
  let enabled: ArticleGlass | undefined;
  function place() {
    const toggle = document.querySelector(".mast .mobile-toggle");
    const mobile = !desktop.matches && !!toggle;
    if (mobile) toggle.before(host);
    else document.body.append(host);
    root.render(
      <ArticleTools
        key={String(mobile) + String(!!enabled)}
        article={article}
        glass={enabled}
        mobile={mobile}
      />,
    );
  }
  desktop.addEventListener("change", place);
  return {
    render(glass: ArticleGlass | undefined) {
      enabled = glass;
      place();
    },
    dispose() {
      desktop.removeEventListener("change", place);
      root.unmount();
      host.remove();
    },
  };
}
