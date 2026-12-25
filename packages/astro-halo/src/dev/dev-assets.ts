import { parse } from "parse5";
import { visitElements } from "../html.ts";

const URL_ATTRIBUTES = new Set([
  "before-hydration-url",
  "component-url",
  "data",
  "href",
  "poster",
  "renderer-url",
  "src",
]);
const SRCSET_ATTRIBUTES = new Set(["imagesrcset", "srcset"]);
const ISLAND_URL_ATTRIBUTES = new Set([
  "component-url",
  "renderer-url",
  "before-hydration-url",
]);

interface SourcePatch {
  end: number;
  replacement: string;
  start: number;
}

interface AttributeValueRange {
  end: number;
  start: number;
}

function stripBase(pathname: string, base: string): string {
  const normalizedBase = `/${base.replace(/^\/+|\/+$/g, "")}`;
  if (normalizedBase === "/") {
    return pathname;
  }
  if (pathname === normalizedBase) {
    return "/";
  }
  return pathname.startsWith(`${normalizedBase}/`)
    ? pathname.slice(normalizedBase.length)
    : pathname;
}

function isDevServerUrl(
  attribute: string,
  value: string,
  base: string,
  tagName?: string,
): boolean {
  if (!value.startsWith("/") || value.startsWith("//")) {
    return false;
  }
  if (ISLAND_URL_ATTRIBUTES.has(attribute)) {
    return true;
  }
  if (attribute === "href" && (tagName === "a" || tagName === "area")) {
    return false;
  }

  const pathname = stripBase(value.split(/[?#]/, 1)[0], base);
  return (
    pathname === "/@vite/client" ||
    pathname === "/@vite/env" ||
    pathname === "/@react-refresh" ||
    pathname === "/@fs" ||
    pathname.startsWith("/@fs/") ||
    pathname === "/@id" ||
    pathname.startsWith("/@id/") ||
    pathname === "/src" ||
    pathname.startsWith("/src/") ||
    pathname === "/node_modules" ||
    pathname.startsWith("/node_modules/") ||
    pathname === "/_astro" ||
    pathname.startsWith("/_astro/") ||
    pathname === "/_image" ||
    pathname.startsWith("/_image?")
  );
}

function locateAttributeValue(
  html: string,
  location: { endOffset: number; startOffset: number },
): AttributeValueRange | null {
  const rawAttribute = html.slice(location.startOffset, location.endOffset);
  const equals = rawAttribute.indexOf("=");
  if (equals === -1) {
    return null;
  }

  let valueStart = equals + 1;
  while (/\s/.test(rawAttribute[valueStart] ?? "")) {
    valueStart += 1;
  }
  if (valueStart >= rawAttribute.length) {
    return null;
  }

  const quote = rawAttribute[valueStart];
  if (quote === '"' || quote === "'") {
    const valueEnd = rawAttribute.lastIndexOf(quote);
    if (valueEnd <= valueStart) {
      return null;
    }
    return {
      end: location.startOffset + valueEnd,
      start: location.startOffset + valueStart + 1,
    };
  }

  let valueEnd = rawAttribute.length;
  while (/\s/.test(rawAttribute[valueEnd - 1] ?? "")) {
    valueEnd -= 1;
  }
  return {
    end: location.startOffset + valueEnd,
    start: location.startOffset + valueStart,
  };
}

function transformSrcset(
  value: string,
  transformUrl: (value: string) => string,
): string {
  return value.replace(
    /(^|,\s*)(\s*)(\/(?!\/)[^\s,]+)/g,
    (match, separator: string, whitespace: string, url: string) => {
      const replacement = transformUrl(url);
      return replacement === url
        ? match
        : `${separator}${whitespace}${replacement}`;
    },
  );
}

function transformCssUrls(
  value: string,
  transformUrl: (value: string) => string,
): string {
  return value.replace(
    /url\(\s*(?:(['"])(.*?)\1|([^'"\s][^)]*?))\s*\)/gi,
    (match, quote: string | undefined, quoted: string, unquoted: string) => {
      const url = (quote ? quoted : unquoted).trim();
      const replacement = transformUrl(url);
      if (replacement === url) {
        return match;
      }
      return `url(${quote ?? ""}${replacement}${quote ?? ""})`;
    },
  );
}

function applyPatches(html: string, patches: SourcePatch[]): string {
  let output = html;
  let previousStart = html.length;
  for (const patch of patches.sort((left, right) => right.start - left.start)) {
    if (patch.end > previousStart) {
      throw new Error("Overlapping HTML source patches were generated.");
    }
    output = `${output.slice(0, patch.start)}${patch.replacement}${output.slice(patch.end)}`;
    previousStart = patch.start;
  }
  return output;
}

function transformDevUrls(
  html: string,
  base: string,
  replacementOrigin: string | undefined,
): { html: string; relativeUrls: string[] } {
  const document = parse(html, { sourceCodeLocationInfo: true });
  const patches: SourcePatch[] = [];
  const relativeUrls: string[] = [];

  const transformUrl = (
    attribute: string,
    value: string,
    tagName?: string,
  ): string => {
    if (!isDevServerUrl(attribute, value, base, tagName)) {
      return value;
    }
    relativeUrls.push(value);
    return replacementOrigin ? `${replacementOrigin}${value}` : value;
  };

  visitElements(document, (element) => {
    const location = element.sourceCodeLocation;
    for (const attribute of element.attrs) {
      const attributeName = attribute.name.toLowerCase();
      // Astro's per-request diagnostic changes even for identical pages.
      if (
        element.tagName === "astro-island" &&
        attributeName === "server-render-time"
      ) {
        const timing = location?.attrs?.[attribute.name];
        if (timing && replacementOrigin) {
          patches.push({
            start: timing.startOffset,
            end: timing.endOffset,
            replacement: "",
          });
        }
        continue;
      }
      if (
        !URL_ATTRIBUTES.has(attributeName) &&
        !SRCSET_ATTRIBUTES.has(attributeName) &&
        attributeName !== "style"
      ) {
        continue;
      }

      const attributeLocation = location?.attrs?.[attribute.name];
      if (!attributeLocation) {
        continue;
      }
      const valueRange = locateAttributeValue(html, attributeLocation);
      if (!valueRange) {
        continue;
      }
      const rawValue = html.slice(valueRange.start, valueRange.end);
      let replacement = rawValue;
      if (SRCSET_ATTRIBUTES.has(attributeName)) {
        replacement = transformSrcset(rawValue, (value) =>
          transformUrl(attributeName, value, element.tagName),
        );
      } else if (attributeName === "style") {
        replacement = transformCssUrls(rawValue, (value) =>
          transformUrl(attributeName, value, element.tagName),
        );
      } else {
        replacement = transformUrl(attributeName, rawValue, element.tagName);
      }

      if (replacement !== rawValue) {
        patches.push({
          end: valueRange.end,
          replacement,
          start: valueRange.start,
        });
      }
    }

    if (element.tagName === "style" && location?.startTag && location.endTag) {
      const start = location.startTag.endOffset;
      const end = location.endTag.startOffset;
      const rawCss = html.slice(start, end);
      const replacement = transformCssUrls(rawCss, (value) =>
        transformUrl("style", value),
      );
      if (replacement !== rawCss) {
        patches.push({ end, replacement, start });
      }
    }
  });

  return {
    html: replacementOrigin ? applyPatches(html, patches) : html,
    relativeUrls,
  };
}

export function absolutizeDevUrls(
  html: string,
  publicOrigin: string,
  base = "/",
): string {
  const origin = new URL(publicOrigin).origin;
  return transformDevUrls(html, base, origin).html;
}

export function findRelativeDevUrls(html: string, base = "/"): string[] {
  return transformDevUrls(html, base, undefined).relativeUrls;
}
