import path from "node:path";
import { fileURLToPath } from "node:url";
import type { IntegrationResolvedRoute } from "astro";
import { isPathInside, pathExists, walkFiles } from "../files.ts";

const PAGE_EXTENSIONS = new Set([".astro", ".html", ".md", ".mdx"]);
export interface FixedRoute {
  entrypoint: string;
  pathname: string;
}

export function routeOutputPath(pathname: string): string {
  if (pathname === "/") {
    return "index.html";
  }

  const normalized = pathname.replace(/^\/+|\/+$/g, "");
  if (!normalized || normalized.includes("..")) {
    throw new TypeError(`Unsafe fixed route pathname "${pathname}".`);
  }

  return `${normalized}.html`;
}

export function normalizeEntrypoint(
  rootPath: string,
  entrypoint: string,
): string {
  const withoutQuery = entrypoint.split(/[?#]/, 1)[0];
  if (withoutQuery.startsWith("file:")) {
    return path.normalize(fileURLToPath(withoutQuery));
  }
  return path.normalize(
    path.isAbsolute(withoutQuery)
      ? withoutQuery
      : path.resolve(rootPath, withoutQuery),
  );
}

export function fixedPagePathname(relativeFile: string): string | null {
  const extension = path.extname(relativeFile);
  if (!PAGE_EXTENSIONS.has(extension)) {
    return null;
  }

  const withoutExtension = relativeFile.slice(0, -extension.length);
  const segments = withoutExtension.split(path.sep);
  if (
    segments.some(
      (segment) =>
        segment.startsWith("_") ||
        segment.includes("[") ||
        segment.includes("]"),
    )
  ) {
    return null;
  }
  if (segments.at(-1)?.toLowerCase() === "index") {
    segments.pop();
  }
  return segments.length === 0 ? "/" : `/${segments.join("/")}`;
}

// Astro's root 404/500 pages return error statuses. Halo instead reads
// error/404.html and error/500.html, both ordinary fixed routes in Astro.
export function isAstroErrorPage(pathname: string): boolean {
  return /^\/(404|500)\/?$/.test(pathname);
}

export function projectRoutes(
  routes: IntegrationResolvedRoute[],
): FixedRoute[] {
  return routes.flatMap((route) =>
    route.type === "page" &&
    route.origin === "project" &&
    typeof route.pathname === "string" &&
    !route.redirect &&
    !isAstroErrorPage(route.pathname)
      ? [{ entrypoint: route.entrypoint, pathname: route.pathname }]
      : [],
  );
}

export async function discoverRoutes(
  root: string,
  pages: string,
  routes: FixedRoute[],
  warn: (message: string) => void,
): Promise<FixedRoute[]> {
  const existing = new Map(
    routes.map((route) => [normalizeEntrypoint(root, route.entrypoint), route]),
  );
  const refreshed = routes.filter(
    (route) =>
      !isPathInside(pages, normalizeEntrypoint(root, route.entrypoint)),
  );
  if (await pathExists(pages)) {
    for (const file of await walkFiles(pages)) {
      const relative = path.relative(pages, file);
      const pathname = fixedPagePathname(relative);
      if (!pathname) continue;
      if (isAstroErrorPage(pathname)) {
        warn(
          `Skipping Astro error page ${relative}. Use src/pages/error${pathname}.astro for Halo.`,
        );
        continue;
      }
      refreshed.push(
        existing.get(path.normalize(file)) ?? {
          entrypoint: path.relative(root, file).replaceAll(path.sep, "/"),
          pathname,
        },
      );
    }
  }
  const outputs = new Set<string>();
  for (const route of refreshed) {
    const output = routeOutputPath(route.pathname);
    if (outputs.has(output))
      throw new Error(
        `Multiple fixed Astro routes map to the Halo template "${output}".`,
      );
    outputs.add(output);
  }
  return refreshed.sort((a, b) => a.pathname.localeCompare(b.pathname));
}
