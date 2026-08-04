function normalize(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
}

/**
 * Matches a system to a platform from an external source's platform list.
 *
 * A naive `platform.name.includes(system.short_name)` is unsafe for short codes:
 * e.g. "nes" is a substring of "snes", so the first mismatch silently returns the
 * wrong platform and every search filtered by it comes back empty. This requires
 * a normalized exact match, or a whole-string containment (length-guarded), or a
 * full word-set match — never a raw short-string substring check.
 */
export function findBestPlatformMatch<T extends { name: string }>(
  systemName: string,
  candidates: T[],
): T | null {
  const target = normalize(systemName);
  if (!target) return null;

  const exact = candidates.find((c) => normalize(c.name) === target);
  if (exact) return exact;

  if (target.length >= 5) {
    const contains = candidates.find((c) => {
      const cn = normalize(c.name);
      return cn.length >= 5 && (cn.includes(target) || target.includes(cn));
    });
    if (contains) return contains;
  }

  const targetWords = target.split(" ").filter((w) => w.length > 2);
  if (targetWords.length > 0) {
    const wordMatch = candidates.find((c) => {
      const cWords = normalize(c.name).split(" ").filter((w) => w.length > 2);
      return cWords.length > 0 && cWords.every((w) => targetWords.includes(w));
    });
    if (wordMatch) return wordMatch;
  }

  return null;
}
