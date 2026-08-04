import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getDb } from "../lib/db";
import {
  listCollectionRoms,
  addRomToCollection,
  removeRomFromCollection,
  moveRomInCollection,
  renameCollection,
  deleteCollection,
} from "../lib/collections";
import { useConfirm } from "../lib/confirmContext";
import { useToast } from "../lib/toastContext";
import type { Collection, Rom, System } from "../types";

interface Props {
  collectionId: number;
  onBack: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function AddRomsPanel({ collectionId, existingIds, onAdded }: { collectionId: number; existingIds: Set<number>; onAdded: () => void }) {
  const [systemId, setSystemId] = useState<number | "all">("all");
  const [search, setSearch] = useState("");
  const toast = useToast();

  const systemsQuery = useQuery({
    queryKey: ["systems-with-counts"],
    queryFn: async () => {
      const db = await getDb();
      return db.select<(System & { rom_count: number })[]>(
        `SELECT s.*, COUNT(r.id) as rom_count FROM systems s LEFT JOIN roms r ON r.system_id = s.id AND r.missing = 0 GROUP BY s.id HAVING rom_count > 0 ORDER BY s.name`,
      );
    },
  });

  const romsQuery = useQuery({
    queryKey: ["add-roms-panel", collectionId, systemId, search],
    queryFn: async () => {
      const db = await getDb();
      const conditions = ["r.missing = 0"];
      const params: unknown[] = [];
      if (systemId !== "all") {
        conditions.push("r.system_id = ?");
        params.push(systemId);
      }
      if (search.trim()) {
        conditions.push("r.title LIKE ?");
        params.push(`%${search.trim()}%`);
      }
      return db.select<(Rom & { system_name: string })[]>(
        `SELECT r.*, s.name as system_name FROM roms r JOIN systems s ON s.id = r.system_id
         WHERE ${conditions.join(" AND ")} ORDER BY r.title LIMIT 100`,
        params,
      );
    },
  });

  async function add(romId: number) {
    try {
      await addRomToCollection(collectionId, romId);
      onAdded();
    } catch (e) {
      toast(`Failed to add: ${String(e)}`, "error");
    }
  }

  return (
    <div style={{ border: "1px solid rgba(128,128,128,0.3)", borderRadius: 8, padding: "1rem", marginTop: "1rem" }}>
      <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem" }}>
        <input placeholder="Search title..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={systemId} onChange={(e) => setSystemId(e.target.value === "all" ? "all" : Number(e.target.value))}>
          <option value="all">All systems</option>
          {systemsQuery.data?.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>
      <ul style={{ maxHeight: 260, overflowY: "auto" }}>
        {romsQuery.data?.map((rom) => (
          <li key={rom.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.25rem 0" }}>
            <span>
              {rom.title} <span style={{ opacity: 0.6, fontSize: "0.85em" }}>({rom.system_name})</span>
            </span>
            <button onClick={() => add(rom.id)} disabled={existingIds.has(rom.id)}>
              {existingIds.has(rom.id) ? "Added" : "Add"}
            </button>
          </li>
        ))}
        {romsQuery.data && romsQuery.data.length === 0 && <li style={{ opacity: 0.6 }}>No matches.</li>}
      </ul>
    </div>
  );
}

export default function CollectionDetail({ collectionId, onBack }: Props) {
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const toast = useToast();

  const collectionQuery = useQuery({
    queryKey: ["collection", collectionId],
    queryFn: async () => {
      const db = await getDb();
      const rows = await db.select<Collection[]>("SELECT * FROM collections WHERE id = ?", [collectionId]);
      return rows[0];
    },
  });

  const romsQuery = useQuery({
    queryKey: ["collection-roms", collectionId],
    queryFn: () => listCollectionRoms(collectionId),
  });

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["collection-roms", collectionId] });
    await queryClient.invalidateQueries({ queryKey: ["collections"] });
  }

  async function remove(romId: number) {
    try {
      await removeRomFromCollection(collectionId, romId);
      await refresh();
    } catch (e) {
      toast(`Failed to remove: ${String(e)}`, "error");
    }
  }

  async function move(romId: number, direction: "up" | "down") {
    await moveRomInCollection(collectionId, romId, direction);
    await refresh();
  }

  function startEdit() {
    setName(collectionQuery.data?.name ?? "");
    setDescription(collectionQuery.data?.description ?? "");
    setEditing(true);
  }

  async function saveEdit() {
    if (!name.trim()) return;
    try {
      await renameCollection(collectionId, name, description);
      setEditing(false);
      await queryClient.invalidateQueries({ queryKey: ["collection", collectionId] });
      await queryClient.invalidateQueries({ queryKey: ["collections"] });
    } catch (e) {
      toast(`Failed to save: ${String(e)}`, "error");
    }
  }

  async function handleDelete() {
    const proceed = await confirmDialog({
      title: "Delete Collection",
      message: `Delete "${collectionQuery.data?.name}"? The ROMs themselves stay in your library — only this collection grouping is removed.`,
      confirmLabel: "Delete",
    });
    if (!proceed) return;
    try {
      await deleteCollection(collectionId);
      await queryClient.invalidateQueries({ queryKey: ["collections"] });
      onBack();
    } catch (e) {
      toast(`Failed to delete: ${String(e)}`, "error");
    }
  }

  const existingIds = new Set((romsQuery.data ?? []).map((r) => r.id));
  const collection = collectionQuery.data;

  return (
    <div>
      <button onClick={onBack} style={{ marginBottom: "1rem" }}>
        ← Back to Collections
      </button>

      {collection && !editing && (
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
          <div>
            <h2 style={{ marginBottom: "0.25rem" }}>{collection.name}</h2>
            {collection.description && <p style={{ opacity: 0.7, maxWidth: 640 }}>{collection.description}</p>}
          </div>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button onClick={startEdit}>Rename</button>
            <button onClick={handleDelete}>Delete Collection</button>
          </div>
        </div>
      )}

      {editing && (
        <div style={{ maxWidth: 420, marginBottom: "1rem" }}>
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%" }} />
          </label>
          <label style={{ display: "block", marginTop: "0.5rem" }}>
            Description
            <input value={description} onChange={(e) => setDescription(e.target.value)} style={{ width: "100%" }} />
          </label>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
            <button onClick={saveEdit} disabled={!name.trim()}>
              Save
            </button>
            <button onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </div>
      )}

      <div style={{ margin: "1rem 0" }}>
        <button onClick={() => setAdding((v) => !v)}>{adding ? "Close" : "Add ROMs"}</button>
      </div>

      {adding && <AddRomsPanel collectionId={collectionId} existingIds={existingIds} onAdded={refresh} />}

      {romsQuery.data && romsQuery.data.length === 0 && (
        <p style={{ opacity: 0.6, marginTop: "1.5rem" }}>No ROMs in this collection yet — click "Add ROMs" above.</p>
      )}

      {romsQuery.data && romsQuery.data.length > 0 && (
        <table style={{ marginTop: "1rem" }}>
          <thead>
            <tr>
              <th></th>
              <th style={{ textAlign: "left" }}>Title</th>
              <th style={{ textAlign: "left" }}>System</th>
              <th style={{ textAlign: "left" }}>Genre</th>
              <th style={{ textAlign: "left" }}>Year</th>
              <th style={{ textAlign: "right" }}>Size</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {romsQuery.data.map((rom, i) => (
              <tr key={rom.id}>
                <td>
                  {rom.cover_art_path ? (
                    <img
                      src={convertFileSrc(rom.cover_art_path)}
                      alt=""
                      style={{ width: 32, height: 32, objectFit: "cover", borderRadius: 3 }}
                    />
                  ) : (
                    <div style={{ width: 32, height: 32, background: "rgba(128,128,128,0.15)", borderRadius: 3 }} />
                  )}
                </td>
                <td>{rom.title}</td>
                <td style={{ opacity: 0.8 }}>{rom.system_name}</td>
                <td style={{ opacity: rom.genre ? 1 : 0.4 }}>{rom.genre ?? "—"}</td>
                <td>{rom.year ?? "—"}</td>
                <td style={{ textAlign: "right" }}>{formatSize(rom.size_bytes)}</td>
                <td style={{ display: "flex", gap: "0.3rem" }}>
                  <button onClick={() => move(rom.id, "up")} disabled={i === 0}>
                    ↑
                  </button>
                  <button onClick={() => move(rom.id, "down")} disabled={i === romsQuery.data.length - 1}>
                    ↓
                  </button>
                  <button onClick={() => remove(rom.id)}>Remove</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}
