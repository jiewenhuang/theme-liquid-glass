import path from "node:path";

const CLIENT_STYLE_EXTENSIONS = new Set([
  ".css",
  ".less",
  ".pcss",
  ".postcss",
  ".sass",
  ".scss",
  ".styl",
  ".stylus",
]);

export interface ModuleGraphNode {
  file: string | null;
  id: string | null;
  importers: Set<ModuleGraphNode>;
}

function normalizeModulePath(file: string): string {
  return path.normalize(file.split(/[?#]/, 1)[0]);
}

export function isClientStyle(file: string): boolean {
  return CLIENT_STYLE_EXTENSIONS.has(path.extname(file).toLowerCase());
}

export function affectedEntrypoints(
  modules: Iterable<ModuleGraphNode>,
  entrypoints: ReadonlySet<string>,
): Set<string> {
  const matches = new Set<string>();
  const pending = [...modules];
  const visited = new Set<ModuleGraphNode>();

  while (pending.length > 0) {
    const module = pending.pop();
    if (!module || visited.has(module)) continue;
    visited.add(module);
    for (const source of [module.file, module.id]) {
      if (!source) continue;
      const file = normalizeModulePath(source);
      if (entrypoints.has(file)) matches.add(file);
    }
    // Tailwind watches its class sources through the stylesheet. Vite handles
    // that CSS update without re-rendering every page importing the stylesheet.
    if (module.file && isClientStyle(module.file)) continue;
    pending.push(...module.importers);
  }

  return matches;
}
