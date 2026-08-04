import type { System } from "../types";

export function normalizeKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "");
}

/** Maps every normalized folder_name/short_name/alias to its system, for O(1) name lookups. */
export function buildSystemNameIndex(systems: System[]): Map<string, System> {
  const index = new Map<string, System>();
  for (const sys of systems) {
    const keys = [sys.folder_name, sys.short_name, ...sys.aliases.split(",").map((a) => a.trim()).filter(Boolean)];
    for (const key of keys) {
      const norm = normalizeKey(key);
      if (norm && !index.has(norm)) index.set(norm, sys);
    }
  }
  return index;
}
