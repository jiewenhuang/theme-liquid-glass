import path from "node:path";

export interface ModuleGraphNode {
  file: string | null;
  id: string | null;
  importers: Set<ModuleGraphNode>;
}

function normalizeModulePath(file: string): string {
  return path.normalize(file.split(/[?#]/, 1)[0]);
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
    pending.push(...module.importers);
  }

  return matches;
}
