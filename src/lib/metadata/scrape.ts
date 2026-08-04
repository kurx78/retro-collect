import * as screenscraper from "./screenscraper";
import * as thegamesdb from "./thegamesdb";
import { downloadCoverArt } from "./download";
import { getDb } from "../db";
import type { Rom, System } from "../../types";
import type { ScrapedMetadata } from "./types";

/** Tries ScreenScraper first (hash-matched, more accurate), falls back to TheGamesDB by title. */
export async function scrapeRom(rom: Rom, system: System): Promise<ScrapedMetadata | null> {
  const ss = await screenscraper.autoScrape(rom, system);
  if (ss) return ss;
  return thegamesdb.autoScrape(rom.title, system);
}

export interface BulkScrapeProgress {
  processed: number;
  total: number;
  matchedScreenscraper: number;
  matchedThegamesdb: number;
  unmatched: number;
  currentTitle: string;
}

export interface ScrapeResultEntry {
  romId: number;
  originalTitle: string;
  found: boolean;
  source: "screenscraper" | "thegamesdb" | null;
  resultTitle: string | null;
  genre: string | null;
  publisher: string | null;
  year: number | null;
  coverArtPath: string | null;
  errorMessage: string | null;
}

export interface BulkScrapeOptions {
  systemIds: number[];
  onProgress: (p: BulkScrapeProgress) => void;
  onResult: (r: ScrapeResultEntry) => void;
  shouldCancel: () => boolean;
}

export async function bulkScrape(opts: BulkScrapeOptions): Promise<BulkScrapeProgress> {
  const db = await getDb();
  const placeholders = opts.systemIds.map(() => "?").join(",");

  const systems = await db.select<System[]>(`SELECT * FROM systems WHERE id IN (${placeholders})`, opts.systemIds);
  const systemById = new Map(systems.map((s) => [s.id, s]));

  const roms = await db.select<Rom[]>(
    `SELECT * FROM roms WHERE missing = 0 AND system_id IN (${placeholders}) ORDER BY title`,
    opts.systemIds,
  );

  const progress: BulkScrapeProgress = {
    processed: 0,
    total: roms.length,
    matchedScreenscraper: 0,
    matchedThegamesdb: 0,
    unmatched: 0,
    currentTitle: "",
  };

  for (const rom of roms) {
    if (opts.shouldCancel()) break;
    const system = systemById.get(rom.system_id);
    if (!system) continue;

    progress.currentTitle = rom.title;
    opts.onProgress({ ...progress });

    try {
      const result = await scrapeRom(rom, system);
      if (result) {
        let coverArtPath: string | null = rom.cover_art_path;
        if (result.coverArtUrl) {
          try {
            coverArtPath = await downloadCoverArt(result.coverArtUrl, rom.id);
          } catch {
            // Keep the existing cover art (if any) if the download fails.
          }
        }
        await db.execute(
          `UPDATE roms SET
             title = COALESCE(?, title),
             year = COALESCE(?, year),
             genre = COALESCE(?, genre),
             publisher = COALESCE(?, publisher),
             description = COALESCE(?, description),
             cover_art_path = ?
           WHERE id = ?`,
          [result.title, result.year, result.genre, result.publisher, result.description, coverArtPath, rom.id],
        );
        if (result.source === "screenscraper") progress.matchedScreenscraper++;
        else progress.matchedThegamesdb++;

        opts.onResult({
          romId: rom.id,
          originalTitle: rom.title,
          found: true,
          source: result.source,
          resultTitle: result.title,
          genre: result.genre,
          publisher: result.publisher,
          year: result.year,
          coverArtPath,
          errorMessage: null,
        });
      } else {
        progress.unmatched++;
        opts.onResult({
          romId: rom.id,
          originalTitle: rom.title,
          found: false,
          source: null,
          resultTitle: null,
          genre: null,
          publisher: null,
          year: null,
          coverArtPath: null,
          errorMessage: null,
        });
      }
    } catch (e) {
      progress.unmatched++;
      opts.onResult({
        romId: rom.id,
        originalTitle: rom.title,
        found: false,
        source: null,
        resultTitle: null,
        genre: null,
        publisher: null,
        year: null,
        coverArtPath: null,
        errorMessage: String(e),
      });
    }

    progress.processed++;
    opts.onProgress({ ...progress });

    // Be polite to both APIs' rate limits between requests.
    await new Promise((r) => setTimeout(r, 350));
  }

  return progress;
}
