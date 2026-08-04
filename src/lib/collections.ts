import { getDb } from "./db";
import type { Collection, Rom } from "../types";

export async function listCollections(): Promise<(Collection & { rom_count: number })[]> {
  const db = await getDb();
  return db.select<(Collection & { rom_count: number })[]>(
    `SELECT c.*, COUNT(cr.rom_id) as rom_count
     FROM collections c
     LEFT JOIN collection_roms cr ON cr.collection_id = c.id
     GROUP BY c.id
     ORDER BY c.name`,
  );
}

export async function createCollection(name: string, description: string): Promise<number> {
  const db = await getDb();
  const result = await db.execute("INSERT INTO collections (name, description) VALUES (?, ?)", [
    name.trim(),
    description.trim() || null,
  ]);
  return result.lastInsertId as number;
}

export async function renameCollection(id: number, name: string, description: string): Promise<void> {
  const db = await getDb();
  await db.execute("UPDATE collections SET name = ?, description = ? WHERE id = ?", [
    name.trim(),
    description.trim() || null,
    id,
  ]);
}

export async function deleteCollection(id: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM collection_roms WHERE collection_id = ?", [id]);
  await db.execute("DELETE FROM collections WHERE id = ?", [id]);
}

export type CollectionRomRow = Rom & { system_name: string; sort_order: number };

export async function listCollectionRoms(collectionId: number): Promise<CollectionRomRow[]> {
  const db = await getDb();
  return db.select<CollectionRomRow[]>(
    `SELECT r.*, s.name as system_name, cr.sort_order
     FROM collection_roms cr
     JOIN roms r ON r.id = cr.rom_id
     JOIN systems s ON s.id = r.system_id
     WHERE cr.collection_id = ?
     ORDER BY cr.sort_order ASC`,
    [collectionId],
  );
}

export async function addRomToCollection(collectionId: number, romId: number): Promise<void> {
  const db = await getDb();
  const existing = await db.select<{ id: number }[]>(
    "SELECT rom_id as id FROM collection_roms WHERE collection_id = ? AND rom_id = ?",
    [collectionId, romId],
  );
  if (existing.length > 0) return;
  const maxOrder = await db.select<{ m: number | null }[]>(
    "SELECT MAX(sort_order) as m FROM collection_roms WHERE collection_id = ?",
    [collectionId],
  );
  const nextOrder = (maxOrder[0]?.m ?? -1) + 1;
  await db.execute("INSERT INTO collection_roms (collection_id, rom_id, sort_order) VALUES (?, ?, ?)", [
    collectionId,
    romId,
    nextOrder,
  ]);
}

export async function removeRomFromCollection(collectionId: number, romId: number): Promise<void> {
  const db = await getDb();
  await db.execute("DELETE FROM collection_roms WHERE collection_id = ? AND rom_id = ?", [collectionId, romId]);
}

export async function moveRomInCollection(
  collectionId: number,
  romId: number,
  direction: "up" | "down",
): Promise<void> {
  const db = await getDb();
  const rows = await db.select<{ rom_id: number; sort_order: number }[]>(
    "SELECT rom_id, sort_order FROM collection_roms WHERE collection_id = ? ORDER BY sort_order ASC",
    [collectionId],
  );
  const index = rows.findIndex((r) => r.rom_id === romId);
  if (index === -1) return;
  const swapWith = direction === "up" ? index - 1 : index + 1;
  if (swapWith < 0 || swapWith >= rows.length) return;

  const a = rows[index];
  const b = rows[swapWith];
  await db.execute("UPDATE collection_roms SET sort_order = ? WHERE collection_id = ? AND rom_id = ?", [
    b.sort_order,
    collectionId,
    a.rom_id,
  ]);
  await db.execute("UPDATE collection_roms SET sort_order = ? WHERE collection_id = ? AND rom_id = ?", [
    a.sort_order,
    collectionId,
    b.rom_id,
  ]);
}
