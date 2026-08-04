import { useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { remove } from "@tauri-apps/plugin-fs";
import { getDb } from "../lib/db";
import { downloadCoverArt } from "../lib/metadata/download";
import {
  fetchGameDetails,
  resolvePlatformId,
  searchGames,
  type GameCandidate,
} from "../lib/metadata/thegamesdb";
import { useConfirm } from "../lib/confirmContext";
import type { Rom, System } from "../types";

interface Props {
  rom: Rom & { system_name: string };
  system: System;
  onClose: () => void;
  onSaved: () => void;
}

export default function RomDetailModal({ rom, system, onClose, onSaved }: Props) {
  const [title, setTitle] = useState(rom.title);
  const [region, setRegion] = useState(rom.region ?? "");
  const [year, setYear] = useState(rom.year != null ? String(rom.year) : "");
  const [genre, setGenre] = useState(rom.genre ?? "");
  const [publisher, setPublisher] = useState(rom.publisher ?? "");
  const [description, setDescription] = useState(rom.description ?? "");
  const [coverArtPath, setCoverArtPath] = useState(rom.cover_art_path);

  const [searching, setSearching] = useState(false);
  const [candidates, setCandidates] = useState<GameCandidate[] | null>(null);
  const [applyingId, setApplyingId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmingClose, setConfirmingClose] = useState(false);
  const confirmDialog = useConfirm();

  const dirty =
    title !== rom.title ||
    region !== (rom.region ?? "") ||
    year !== (rom.year != null ? String(rom.year) : "") ||
    genre !== (rom.genre ?? "") ||
    publisher !== (rom.publisher ?? "") ||
    description !== (rom.description ?? "") ||
    coverArtPath !== rom.cover_art_path;

  function requestClose() {
    if (dirty) {
      setConfirmingClose(true);
    } else {
      onClose();
    }
  }

  async function search() {
    setSearching(true);
    setError(null);
    setCandidates(null);
    try {
      const platformId = await resolvePlatformId(system);
      const results = await searchGames(title, platformId);
      setCandidates(results);
    } catch (e) {
      setError(String(e));
    } finally {
      setSearching(false);
    }
  }

  async function applyCandidate(candidate: GameCandidate) {
    setApplyingId(candidate.id);
    setError(null);
    try {
      const details = await fetchGameDetails(candidate.id);
      if (details.title) setTitle(details.title);
      if (details.year != null) setYear(String(details.year));
      if (details.genre) setGenre(details.genre);
      if (details.publisher) setPublisher(details.publisher);
      if (details.description) setDescription(details.description);
      if (details.coverArtUrl) {
        const savedPath = await downloadCoverArt(details.coverArtUrl, rom.id);
        setCoverArtPath(savedPath);
      }
      setCandidates(null);
    } catch (e) {
      setError(String(e));
    } finally {
      setApplyingId(null);
    }
  }

  async function purgeMetadata() {
    const proceed = await confirmDialog({
      title: "Purge Metadata",
      message: "Clear genre, publisher, region, year, description, and cover art for this ROM? The title and file itself are kept.",
      confirmLabel: "Purge",
    });
    if (!proceed) return;
    setRegion("");
    setYear("");
    setGenre("");
    setPublisher("");
    setDescription("");
    setCoverArtPath(null);
    setCandidates(null);
  }

  async function save() {
    setSaving(true);
    setError(null);
    try {
      const db = await getDb();
      const parsedYear = year.trim() ? parseInt(year, 10) : null;
      await db.execute(
        `UPDATE roms SET title = ?, region = ?, year = ?, genre = ?, publisher = ?, description = ?, cover_art_path = ?
         WHERE id = ?`,
        [
          title.trim(),
          region.trim() || null,
          Number.isFinite(parsedYear) ? parsedYear : null,
          genre.trim() || null,
          publisher.trim() || null,
          description.trim() || null,
          coverArtPath,
          rom.id,
        ],
      );
      // Clean up the old cover art file if it was replaced or cleared, so purging/rescraping
      // doesn't leave orphaned images behind in the app data folder.
      if (rom.cover_art_path && rom.cover_art_path !== coverArtPath) {
        try {
          await remove(rom.cover_art_path);
        } catch {
          // Non-fatal — file may already be gone.
        }
      }
      onSaved();
      onClose();
    } catch (e) {
      setError(String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop" onClick={requestClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        {confirmingClose ? (
          <div>
            <h3 style={{ marginTop: 0 }}>Unsaved changes</h3>
            <p style={{ opacity: 0.8 }}>You've made changes to this ROM's metadata. What would you like to do?</p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "1rem" }}>
              <button onClick={() => setConfirmingClose(false)}>Keep Editing</button>
              <button onClick={onClose}>Discard Changes</button>
              <button onClick={save} disabled={saving}>
                {saving ? "Saving..." : "Save & Close"}
              </button>
            </div>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <h3 style={{ margin: 0 }}>Edit ROM</h3>
              <button onClick={requestClose}>Close</button>
            </div>

            <div style={{ display: "flex", gap: "1.25rem", marginTop: "1rem" }}>
              <div style={{ width: 140, flexShrink: 0 }}>
                {coverArtPath ? (
                  <img
                    src={convertFileSrc(coverArtPath)}
                    alt="Cover art"
                    style={{ width: "100%", borderRadius: 4, objectFit: "cover" }}
                  />
                ) : (
                  <div
                    style={{
                      width: "100%",
                      aspectRatio: "3/4",
                      background: "rgba(128,128,128,0.2)",
                      borderRadius: 4,
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      fontSize: "0.8em",
                      opacity: 0.6,
                      textAlign: "center",
                    }}
                  >
                    No cover art
                  </div>
                )}
                <p style={{ fontSize: "0.8em", opacity: 0.6, marginTop: "0.5rem", wordBreak: "break-all" }}>
                  {rom.filename}
                </p>
              </div>

              <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: "0.5rem" }}>
                <label>
                  Title
                  <input value={title} onChange={(e) => setTitle(e.target.value)} style={{ width: "100%" }} />
                </label>
                <div style={{ display: "flex", gap: "0.5rem" }}>
                  <label style={{ flex: 1, minWidth: 0 }}>
                    Region
                    <input value={region} onChange={(e) => setRegion(e.target.value)} style={{ width: "100%" }} />
                  </label>
                  <label style={{ flex: 1, minWidth: 0 }}>
                    Year
                    <input value={year} onChange={(e) => setYear(e.target.value)} style={{ width: "100%" }} />
                  </label>
                </div>
                <label>
                  Genre
                  <input value={genre} onChange={(e) => setGenre(e.target.value)} style={{ width: "100%" }} />
                </label>
                <label>
                  Publisher
                  <input value={publisher} onChange={(e) => setPublisher(e.target.value)} style={{ width: "100%" }} />
                </label>
                <label>
                  Description
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    rows={4}
                    style={{ width: "100%", resize: "vertical" }}
                  />
                </label>
              </div>
            </div>

            <div style={{ marginTop: "1rem", borderTop: "1px solid rgba(128,128,128,0.3)", paddingTop: "1rem" }}>
              <button onClick={search} disabled={searching}>
                {searching ? "Searching TheGamesDB..." : "Search TheGamesDB"}
              </button>{" "}
              <button onClick={purgeMetadata}>Purge Metadata</button>

              {error && <p style={{ color: "#e05555" }}>{error}</p>}

              {candidates && (
                <ul style={{ maxHeight: 180, overflowY: "auto", marginTop: "0.5rem" }}>
                  {candidates.length === 0 && <li style={{ opacity: 0.6 }}>No matches found.</li>}
                  {candidates.map((c) => (
                    <li
                      key={c.id}
                      style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "0.25rem 0" }}
                    >
                      <span>
                        {c.title} {c.releaseDate ? `(${c.releaseDate.slice(0, 4)})` : ""}
                      </span>
                      <button onClick={() => applyCandidate(c)} disabled={applyingId != null}>
                        {applyingId === c.id ? "Applying..." : "Use this"}
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div style={{ marginTop: "1rem", display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
              <button onClick={requestClose}>Cancel</button>
              <button onClick={save} disabled={saving}>
                {saving ? "Saving..." : "Save"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
