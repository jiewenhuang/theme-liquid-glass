import { parse } from "parse5";
import { visitElements } from "../html.ts";

function localTarget(expression: string, source: string): string | null {
  const value = expression.trim();
  const body =
    value.startsWith("~{") && value.endsWith("}") ? value.slice(2, -1) : value;
  // Only statically identifiable local paths. The selector and its arguments
  // may themselves be dynamic, even when the file name is known.
  const name = body
    .split("::", 1)[0]
    .trim()
    .replace(/^(['"])(.*)\1$/, "$2");
  if (
    !name ||
    name === "this" ||
    name === "_" ||
    name.startsWith("//") ||
    !/^[\p{L}\p{N}_.\-/]+$/u.test(name)
  )
    return null;
  const target = name.replace(/^\//, "");
  if (
    target.split("/").some((part) => !part || part === "." || part === "..")
  ) {
    throw new Error(`Invalid local template path "${name}" in ${source}.`);
  }
  return target.endsWith(".html") ? target : `${target}.html`;
}

export function fragmentReferences(file: string, html: string): Set<string> {
  const refs = new Set<string>();
  if (!/th[:-](?:insert|replace)/i.test(html)) return refs;
  visitElements(parse(html), (element) => {
    for (const { name, value } of element.attrs) {
      if (!/^(?:th:|data-th-)(?:replace|insert)$/.test(name)) continue;
      const target = localTarget(value, file);
      if (target) refs.add(target);
    }
  });
  return refs;
}

export type FragmentIndex = Map<string, Set<string>>;

export function validateFragments(index: FragmentIndex): void {
  for (const [source, targets] of index) {
    for (const target of targets) {
      if (!index.has(target))
        throw new Error(
          `Missing Halo template "${target}" referenced by "${source}".`,
        );
    }
  }
}
