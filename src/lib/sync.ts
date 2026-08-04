import { getDb } from "./db";
import { importFolder, mergeSummaries, type ImportSummary } from "./import";
import type { SyncFolder } from "../types";

export async function listSyncFolders(): Promise<SyncFolder[]> {
  const db = await getDb();
  return db.select<SyncFolder[]>("SELECT * FROM sync_folders ORDER BY path");
}

export async function removeSyncFolder(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM sync_folders WHERE id = ?", [id]);
}

const EMPTY_SUMMARY: ImportSummary = {
  added: 0,
  updated: 0,
  duplicates: 0,
  unmatched: 0,
  ambiguous: 0,
  markedMissing: 0,
  unmatchedExtensions: [],
  ambiguousExtensions: [],
};

export async function syncAllFolders(): Promise<ImportSummary> {
  const folders = await listSyncFolders();
  let total = EMPTY_SUMMARY;
  for (const folder of folders) {
    try {
      const result = await importFolder(folder.path);
      total = mergeSummaries(total, result);
    } catch {
      // A folder that's been unplugged/renamed shouldn't block syncing the rest.
    }
  }
  return total;
}
