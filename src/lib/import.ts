import { invoke } from "@tauri-apps/api/core";
import { getDb } from "./db";
import { normalizeKey, buildSystemNameIndex } from "./systemMatch";
import type { System } from "../types";

export interface ScannedFile {
  file_path: string;
  filename: string;
  extension: string;
  size_bytes: number;
  crc32_hash: string;
}

export interface ImportSummary {
  added: number;
  updated: number;
  duplicates: number;
  unmatched: number;
  ambiguous: number;
  markedMissing: number;
  unmatchedExtensions: string[];
  ambiguousExtensions: string[];
}

function deriveTitle(filename: string): string {
  const withoutExt = filename.replace(/\.[^./]+$/, "");
  return withoutExt.replace(/_+/g, " ").trim();
}

function parentFolderName(filePath: string): string {
  const segments = filePath.split(/[\\/]/).filter(Boolean);
  return segments[segments.length - 2] ?? "";
}

/**
 * Disc-based formats (.chd, .iso, .cue, .bin) are shared by several systems, so the
 * extension alone can't identify the system. Prefer the containing folder name (how
 * RetroArch/EmulationStation/Batocera libraries are normally organized) — matched
 * against each system's folder_name, short_name, and known aliases — and only fall
 * back to extension when it maps to exactly one system.
 */
function resolveSystem(
  file: ScannedFile,
  folderIndex: Map<string, System>,
  extToSystems: Map<string, System[]>,
): System | "ambiguous" | null {
  const folder = normalizeKey(parentFolderName(file.file_path));
  const byFolder = folderIndex.get(folder);
  if (byFolder) return byFolder;

  const candidates = extToSystems.get(file.extension);
  if (!candidates || candidates.length === 0) return null;
  if (candidates.length === 1) return candidates[0];
  return "ambiguous";
}

export async function importFolder(root: string): Promise<ImportSummary> {
  const scanned = await invoke<ScannedFile[]>("scan_directory", { root });
  const db = await getDb();
  const systems = await db.select<System[]>("SELECT * FROM systems");

  const folderIndex = buildSystemNameIndex(systems);
  const extToSystems = new Map<string, System[]>();
  for (const sys of systems) {
    for (const ext of sys.extensions.split(",")) {
      const key = ext.trim();
      const list = extToSystems.get(key) ?? [];
      list.push(sys);
      extToSystems.set(key, list);
    }
  }

  const summary: ImportSummary = {
    added: 0,
    updated: 0,
    duplicates: 0,
    unmatched: 0,
    ambiguous: 0,
    markedMissing: 0,
    unmatchedExtensions: [],
    ambiguousExtensions: [],
  };
  const unmatchedExtSet = new Set<string>();
  const ambiguousExtSet = new Set<string>();
  const seenPaths = new Set<string>();

  for (const file of scanned) {
    const resolved = resolveSystem(file, folderIndex, extToSystems);
    if (resolved === null) {
      summary.unmatched++;
      unmatchedExtSet.add(file.extension);
      continue;
    }
    if (resolved === "ambiguous") {
      summary.ambiguous++;
      ambiguousExtSet.add(file.extension);
      continue;
    }
    const system = resolved;
    seenPaths.add(file.file_path);

    const existingByPath = await db.select<{ id: number }[]>(
      "SELECT id FROM roms WHERE file_path = ?",
      [file.file_path],
    );
    if (existingByPath.length > 0) {
      await db.execute(
        "UPDATE roms SET size_bytes = ?, crc32_hash = ?, last_seen_at = datetime('now'), missing = 0 WHERE id = ?",
        [file.size_bytes, file.crc32_hash, existingByPath[0].id],
      );
      summary.updated++;
      continue;
    }

    const existingByHash = await db.select<{ id: number }[]>(
      "SELECT id FROM roms WHERE system_id = ? AND crc32_hash = ?",
      [system.id, file.crc32_hash],
    );
    if (existingByHash.length > 0) {
      summary.duplicates++;
      continue;
    }

    await db.execute(
      `INSERT INTO roms (system_id, file_path, filename, size_bytes, crc32_hash, title)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [system.id, file.file_path, file.filename, file.size_bytes, file.crc32_hash, deriveTitle(file.filename)],
    );
    summary.added++;
  }

  const normalizedRoot = root.replace(/\\/g, "/").replace(/\/$/, "");
  const catalogedUnderRoot = await db.select<{ id: number; file_path: string }[]>(
    "SELECT id, file_path FROM roms WHERE missing = 0",
  );
  for (const rom of catalogedUnderRoot) {
    const normalizedPath = rom.file_path.replace(/\\/g, "/");
    if (normalizedPath.startsWith(normalizedRoot + "/") && !seenPaths.has(rom.file_path)) {
      await db.execute("UPDATE roms SET missing = 1 WHERE id = ?", [rom.id]);
      summary.markedMissing++;
    }
  }

  summary.unmatchedExtensions = Array.from(unmatchedExtSet).sort();
  summary.ambiguousExtensions = Array.from(ambiguousExtSet).sort();

  await db.execute(
    `INSERT INTO sync_folders (path, last_synced_at) VALUES (?, datetime('now'))
     ON CONFLICT(path) DO UPDATE SET last_synced_at = excluded.last_synced_at`,
    [root],
  );

  return summary;
}

export function summaryHasChanges(summary: ImportSummary): boolean {
  return summary.added > 0 || summary.updated > 0 || summary.markedMissing > 0;
}

export function mergeSummaries(a: ImportSummary, b: ImportSummary): ImportSummary {
  return {
    added: a.added + b.added,
    updated: a.updated + b.updated,
    duplicates: a.duplicates + b.duplicates,
    unmatched: a.unmatched + b.unmatched,
    ambiguous: a.ambiguous + b.ambiguous,
    markedMissing: a.markedMissing + b.markedMissing,
    unmatchedExtensions: Array.from(new Set([...a.unmatchedExtensions, ...b.unmatchedExtensions])).sort(),
    ambiguousExtensions: Array.from(new Set([...a.ambiguousExtensions, ...b.ambiguousExtensions])).sort(),
  };
}
