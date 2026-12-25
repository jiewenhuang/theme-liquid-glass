import type { AddressInfo } from "node:net";
import { routeOutputPath, type FixedRoute } from "../routes/discovery.ts";
import { absolutizeDevUrls } from "./dev-assets.ts";
import { DEV_MARKER } from "./publisher.ts";

export function listenerOrigin(address: AddressInfo, https: boolean): string {
  const host =
    address.address === "::" || address.address === "0.0.0.0"
      ? "localhost"
      : address.address;
  const hostname = host.includes(":") ? `[${host}]` : host;
  return `${https ? "https" : "http"}://${hostname}:${address.port}`;
}

interface RenderOptions {
  base: string;
  internalOrigin: string;
  publicOrigin?: string;
  timeoutMs: number;
}

function joinUrlPath(...parts: string[]): string {
  const joined = parts
    .filter(Boolean)
    .map((part) => part.replace(/^\/+|\/+$/g, ""))
    .filter(Boolean)
    .join("/");
  return `/${joined}`;
}

function addDevMarker(html: string): string {
  if (/<!doctype html>/i.test(html)) {
    return html.replace(
      /<!doctype html>/i,
      (doctype) => `${doctype}\n${DEV_MARKER}`,
    );
  }
  return `${DEV_MARKER}\n${html}`;
}

export async function renderRoutes(
  routes: FixedRoute[],
  options: RenderOptions,
  signal: AbortSignal,
): Promise<Map<string, string>> {
  const results: Array<{ pathname: string; html: string }> = [];
  let nextIndex = 0;
  let firstError: unknown;
  const failed = new AbortController();
  const workerSignal = AbortSignal.any([signal, failed.signal]);
  const workerCount = Math.min(4, routes.length);

  const worker = async () => {
    try {
      while (nextIndex < routes.length) {
        const index = nextIndex++;
        const route = routes[index];
        results[index] = {
          html: await renderRoute(options, route, workerSignal),
          pathname: route.pathname,
        };
      }
    } catch (error) {
      firstError ??= error;
      failed.abort(error);
      throw error;
    }
  };

  await Promise.allSettled(Array.from({ length: workerCount }, () => worker()));
  if (firstError !== undefined) {
    throw firstError;
  }
  return new Map(
    results.map(({ pathname, html }) => [
      routeOutputPath(pathname),
      addDevMarker(html),
    ]),
  );
}

async function renderRoute(
  options: RenderOptions,
  route: FixedRoute,
  signal: AbortSignal,
): Promise<string> {
  const requestPath = joinUrlPath(options.base, route.pathname);
  const requestUrl = new URL(requestPath, options.internalOrigin);
  const timeout = new AbortController();
  const timer = setTimeout(() => timeout.abort(), options.timeoutMs);

  try {
    const response = await fetch(requestUrl, {
      headers: { accept: "text/html" },
      signal: AbortSignal.any([signal, timeout.signal]),
    });
    if (!response.ok) {
      throw new Error(
        `Failed to render ${route.entrypoint} at ${requestUrl}: ${response.status} ${response.statusText}`,
      );
    }
    const renderedHtml = await response.text();
    return absolutizeDevUrls(
      renderedHtml,
      options.publicOrigin ?? options.internalOrigin,
      options.base,
    );
  } catch (error) {
    if (timeout.signal.aborted && !signal.aborted) {
      throw new Error(
        `Timed out after ${options.timeoutMs}ms while rendering ${route.entrypoint} at ${requestUrl}.`,
        { cause: error },
      );
    }
    throw error;
  } finally {
    clearTimeout(timer);
  }
}
