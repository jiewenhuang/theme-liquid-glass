import { promises as fs } from "node:fs";
import path from "node:path";
import { walkFiles } from "../files.ts";
import { findRelativeDevUrls } from "../dev/dev-assets.ts";
import {
  DEV_MARKER,
  JOURNAL_FILENAME,
  MANIFEST_FILENAME,
} from "../dev/publisher.ts";
import {
  fragmentReferences,
  validateFragments,
  type FragmentIndex,
} from "./fragments.ts";

export function validateHtml(
  file: string,
  html: string,
  options: { devBase?: string; publicOrigin?: string },
): Set<string> {
  if (/<(?:th|halo)\s+:[A-Za-z]/.test(html)) {
    throw new Error(`Broken dialect tag found in ${file}.`);
  }
  if (options.devBase !== undefined) {
    const [url] = findRelativeDevUrls(html, options.devBase);
    if (url)
      throw new Error(
        `Development template ${file} contains relative Vite URL "${url}".`,
      );
  } else {
    const forbidden = [
      DEV_MARKER,
      "/@vite/client",
      "/@vite/env",
      "/@fs/",
      "/@id/",
      MANIFEST_FILENAME,
      JOURNAL_FILENAME,
      options.publicOrigin,
    ];
    const match =
      forbidden.find((value) => value && html.includes(value)) ??
      html.match(
        /https?:\/\/(?:localhost|127\.0\.0\.1|\[::1\]):\d+\/(?:[^/"'\s]+\/)*(?:src|node_modules|_astro|_image|@vite)\//i,
      )?.[0];
    if (match)
      throw new Error(`Production template ${file} contains "${match}".`);
  }
  return fragmentReferences(file, html);
}

export function validateProductionFile(
  file: string,
  content: Uint8Array,
  index: FragmentIndex,
  publicOrigin?: string,
): void {
  const name = path.posix.basename(file);
  if (
    name === MANIFEST_FILENAME ||
    name === JOURNAL_FILENAME ||
    name.includes(".astro-halo-tmp-")
  ) {
    throw new Error(
      `Production output contains development state file "${file}".`,
    );
  }
  if (file.endsWith(".html")) {
    index.set(
      file,
      validateHtml(file, Buffer.from(content).toString("utf8"), {
        publicOrigin,
      }),
    );
  }
}

export async function validateBuildOutput(
  directory: string,
  publicOrigin?: string,
): Promise<void> {
  const index: FragmentIndex = new Map();
  for (const absolute of await walkFiles(directory)) {
    const relative = path
      .relative(directory, absolute)
      .replaceAll(path.sep, "/");
    const content = relative.endsWith(".html")
      ? await fs.readFile(absolute)
      : new Uint8Array();
    validateProductionFile(relative, content, index, publicOrigin);
  }
  validateFragments(index);
}
