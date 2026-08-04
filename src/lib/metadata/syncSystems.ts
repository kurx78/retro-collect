import { getDb } from "../db";
import { hasCredentials, fetchPlatforms } from "./screenscraper";
import { findBestPlatformMatch } from "./matchPlatform";
import type { System, SystemCategory } from "../../types";

export interface SyncSummary {
  matched: number;
  renamed: number;
  addedFromScreenScraper: number;
  removedEmpty: number;
  keptButUnmatched: { name: string; romCount: number }[];
  errors: string[];
}

function guessCategory(rawType: string | null): SystemCategory {
  if (!rawType) return "console";
  const t = rawType.toLowerCase();
  if (t.includes("arcade")) return "arcade";
  if (t.includes("portable") || t.includes("handheld") || t.includes("console de poche")) return "portable";
  if (t.includes("computer") || t.includes("ordinateur")) return "computer";
  return "console";
}

/**
 * Rewrites the systems catalog to mirror ScreenScraper's own list exactly: matched
 * systems are renamed to ScreenScraper's exact name, systems ScreenScraper has that we
 * don't get added, and systems we have that ScreenScraper doesn't get dropped — but only
 * if they have no cataloged ROMs. Populated-but-unmatched systems are left alone and
 * reported so nothing gets silently deleted out from under an existing collection.
 */
export async function syncSystemsWithScreenScraper(): Promise<SyncSummary> {
  if (!(await hasCredentials())) {
    throw new Error("Set your ScreenScraper credentials in Settings first.");
  }

  const db = await getDb();
  const ssPlatforms = await fetchPlatforms();
  const ours = await db.select<(System & { rom_count: number })[]>(
    `SELECT s.*, COUNT(r.id) as rom_count FROM systems s LEFT JOIN roms r ON r.system_id = s.id GROUP BY s.id`,
  );

  const summary: SyncSummary = {
    matched: 0,
    renamed: 0,
    addedFromScreenScraper: 0,
    removedEmpty: 0,
    keptButUnmatched: [],
    errors: [],
  };
  const matchedSsIds = new Set<number>();

  for (const sys of ours) {
    try {
      const match = findBestPlatformMatch(sys.name, ssPlatforms);
      if (match) {
        matchedSsIds.add(match.id);
        summary.matched++;
        if (match.name !== sys.name) {
          await db.execute("UPDATE systems SET name = ?, screenscraper_platform_id = ? WHERE id = ?", [
            match.name,
            match.id,
            sys.id,
          ]);
          summary.renamed++;
        } else {
          await db.execute("UPDATE systems SET screenscraper_platform_id = ? WHERE id = ?", [match.id, sys.id]);
        }
      } else if (sys.rom_count === 0) {
        await db.execute("DELETE FROM systems WHERE id = ?", [sys.id]);
        summary.removedEmpty++;
      } else {
        summary.keptButUnmatched.push({ name: sys.name, romCount: sys.rom_count });
      }
    } catch (e) {
      summary.errors.push(`${sys.name}: ${String(e)}`);
    }
  }

  for (const platform of ssPlatforms) {
    if (matchedSsIds.has(platform.id)) continue;
    try {
      const shortName = platform.name.toLowerCase().replace(/[^a-z0-9]+/g, "") || `ss${platform.id}`;
      const category = guessCategory(platform.rawType);
      await db.execute(
        `INSERT INTO systems (name, short_name, folder_name, extensions, category, description, screenscraper_platform_id)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [platform.name, shortName, shortName, ".zip,.bin", category, platform.name, platform.id],
      );
      summary.addedFromScreenScraper++;
    } catch (e) {
      summary.errors.push(`${platform.name} (new): ${String(e)}`);
    }
  }

  return summary;
}
