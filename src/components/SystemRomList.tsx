import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getDb } from "../lib/db";
import RomDetailModal from "./RomDetailModal";
import AddToCollectionMenu from "./AddToCollectionMenu";
import { useConfirm } from "../lib/confirmContext";
import { useToast } from "../lib/toastContext";
import type { Rom, System } from "../types";

type SortField = "title" | "size_bytes" | "added_at" | "year";
type RomRow = Rom & { system_name: string };

interface Props {
  systemId: number;
  onBack: () => void;
}

function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export default function SystemRomList({ systemId, onBack }: Props) {
  const [search, setSearch] = useState("");
  const [sortField, setSortField] = useState<SortField>("title");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("asc");
  const [showMissing, setShowMissing] = useState(false);
  const [selectedRom, setSelectedRom] = useState<RomRow | null>(null);
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const toast = useToast();

  const systemQuery = useQuery({
    queryKey: ["system", systemId],
    queryFn: async () => {
      const db = await getDb();
      const rows = await db.select<System[]>("SELECT * FROM systems WHERE id = ?", [systemId]);
      return rows[0];
    },
  });

  const romsQuery = useQuery({
    queryKey: ["roms", systemId, search, sortField, sortDir, showMissing],
    queryFn: async () => {
      const db = await getDb();
      const conditions: string[] = ["r.system_id = ?"];
      const params: unknown[] = [systemId];

      if (!showMissing) conditions.push("r.missing = 0");
      if (search.trim()) {
        conditions.push("r.title LIKE ?");
        params.push(`%${search.trim()}%`);
      }

      const sql = `
        SELECT r.*, s.name as system_name
        FROM roms r
        JOIN systems s ON s.id = r.system_id
        WHERE ${conditions.join(" AND ")}
        ORDER BY r.${sortField} COLLATE NOCASE ${sortDir === "asc" ? "ASC" : "DESC"}
      `;
      return db.select<RomRow[]>(sql, params);
    },
  });

  function toggleSort(field: SortField) {
    if (field === sortField) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortField(field);
      setSortDir("asc");
    }
  }

  async function removeFromCatalog(id: number) {
    const proceed = await confirmDialog({
      title: "Remove ROM",
      message: "Remove this ROM from the catalog? This does not delete the file on disk.",
      confirmLabel: "Remove",
    });
    if (!proceed) return;
    try {
      const db = await getDb();
      await db.execute("DELETE FROM roms WHERE id = ?", [id]);
      await refresh();
      toast("Removed from catalog.");
    } catch (e) {
      toast(`Failed to remove: ${String(e)}`, "error");
    }
  }

  async function refresh() {
    await queryClient.invalidateQueries({ queryKey: ["roms"] });
    await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
  }

  const system = systemQuery.data;

  return (
    <div>
      <button onClick={onBack} style={{ marginBottom: "1rem" }}>
        ← Back to Library
      </button>

      {system && (
        <>
          <h2>{system.name}</h2>
          <p style={{ opacity: 0.7, maxWidth: 640 }}>{system.description}</p>
        </>
      )}

      <div style={{ display: "flex", gap: "0.75rem", alignItems: "center", margin: "1rem 0", flexWrap: "wrap" }}>
        <input placeholder="Search title..." value={search} onChange={(e) => setSearch(e.target.value)} />
        <label style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
          <input type="checkbox" checked={showMissing} onChange={(e) => setShowMissing(e.target.checked)} />
          Show missing files
        </label>
      </div>

      {romsQuery.isLoading && <p>Loading...</p>}
      {romsQuery.error && <p>Failed to load: {String(romsQuery.error)}</p>}

      {romsQuery.data && (
        <table>
          <thead>
            <tr>
              <th></th>
              <th style={{ textAlign: "left", cursor: "pointer" }} onClick={() => toggleSort("title")}>
                Title {sortField === "title" && (sortDir === "asc" ? "▲" : "▼")}
              </th>
              <th style={{ textAlign: "left" }}>Genre</th>
              <th style={{ textAlign: "left" }}>Publisher</th>
              <th style={{ textAlign: "left" }}>Region</th>
              <th style={{ textAlign: "left", cursor: "pointer" }} onClick={() => toggleSort("year")}>
                Year {sortField === "year" && (sortDir === "asc" ? "▲" : "▼")}
              </th>
              <th style={{ textAlign: "right", cursor: "pointer" }} onClick={() => toggleSort("size_bytes")}>
                Size {sortField === "size_bytes" && (sortDir === "asc" ? "▲" : "▼")}
              </th>
              <th style={{ textAlign: "left", cursor: "pointer" }} onClick={() => toggleSort("added_at")}>
                Added {sortField === "added_at" && (sortDir === "asc" ? "▲" : "▼")}
              </th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {romsQuery.data.map((rom) => (
              <tr key={rom.id} style={{ opacity: rom.missing ? 0.5 : 1, cursor: "pointer" }} onClick={() => setSelectedRom(rom)}>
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
                <td>
                  {rom.title}
                  {rom.missing === 1 && (
                    <span style={{ marginLeft: "0.5rem", fontSize: "0.8em", color: "#e0a555" }}>missing</span>
                  )}
                </td>
                <td style={{ opacity: rom.genre ? 1 : 0.4 }}>{rom.genre ?? "—"}</td>
                <td style={{ opacity: rom.publisher ? 1 : 0.4 }}>{rom.publisher ?? "—"}</td>
                <td style={{ opacity: rom.region ? 1 : 0.4 }}>{rom.region ?? "—"}</td>
                <td>{rom.year ?? "—"}</td>
                <td style={{ textAlign: "right" }}>{formatSize(rom.size_bytes)}</td>
                <td>{rom.added_at.slice(0, 10)}</td>
                <td style={{ display: "flex", gap: "0.4rem" }}>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedRom(rom);
                    }}
                  >
                    Edit / Metadata
                  </button>
                  <AddToCollectionMenu romId={rom.id} />
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      removeFromCatalog(rom.id);
                    }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {romsQuery.data && romsQuery.data.length === 0 && (
        <p style={{ opacity: 0.6, marginTop: "2rem" }}>No ROMs match your filters for this system.</p>
      )}

      {selectedRom && system && (
        <RomDetailModal
          rom={selectedRom}
          system={system}
          onClose={() => setSelectedRom(null)}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
