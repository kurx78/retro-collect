import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  installArtBookNext,
  getInstalledArtPackState,
  ART_BOOK_NEXT,
  ART_BOOK_NEXT_CATALOGS,
  type ArtPackInstallSummary,
  type ArtPackInstallProgress,
  type InstalledArtPackState,
} from "../lib/artPack";
import { useConfirm } from "../lib/confirmContext";
import { useActivity } from "../lib/activityContext";

export default function ArtPackSettings() {
  const [catalogId, setCatalogId] = useState(ART_BOOK_NEXT_CATALOGS[0].id);
  const [installed, setInstalled] = useState<InstalledArtPackState | null>(null);
  const [installingArt, setInstallingArt] = useState(false);
  const [artProgress, setArtProgress] = useState<ArtPackInstallProgress | null>(null);
  const [artResult, setArtResult] = useState<ArtPackInstallSummary | null>(null);
  const [artError, setArtError] = useState<string | null>(null);
  const artCancelRef = useRef(false);
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const { setActivity } = useActivity();

  useEffect(() => {
    getInstalledArtPackState().then(setInstalled);
  }, []);

  const catalogLabel = (id: string) => ART_BOOK_NEXT_CATALOGS.find((c) => c.id === id)?.label ?? id;

  async function installArtPack() {
    const proceed = await confirmDialog({
      title: "Install Art Pack",
      message: `This downloads the "${catalogLabel(catalogId)}" set directly from ${ART_BOOK_NEXT.name}'s own GitHub repo (${ART_BOOK_NEXT.url}) into your local app data — same as how ES-DE and Batocera's theme downloaders work. It overwrites any existing card art for systems it has a match for. Continue?`,
      confirmLabel: "Install",
    });
    if (!proceed) return;
    setInstallingArt(true);
    setArtError(null);
    setArtResult(null);
    setArtProgress(null);
    artCancelRef.current = false;
    setActivity({
      label: `Installing ${ART_BOOK_NEXT.name} art pack`,
      onConfirmLeave: () => {
        artCancelRef.current = true;
      },
    });

    try {
      const result = await installArtBookNext({
        catalogId,
        onProgress: setArtProgress,
        shouldCancel: () => artCancelRef.current,
      });
      setArtResult(result);
      if (!result.cancelled) setInstalled(await getInstalledArtPackState());
      await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
    } catch (e) {
      setArtError(String(e));
    } finally {
      setInstallingArt(false);
      setArtProgress(null);
      setActivity(null);
    }
  }

  return (
    <div>
      <h3 style={{ marginTop: "1.5rem" }}>Console Card Art</h3>
      <p style={{ opacity: 0.7, maxWidth: 620 }}>
        Installs system card art fetched directly from{" "}
        <a href={ART_BOOK_NEXT.url} target="_blank" rel="noreferrer">
          {ART_BOOK_NEXT.name}
        </a>
        's own GitHub repo, the same way EmulationStation-DE's and Batocera's built-in theme
        downloaders work — the art is fetched to your machine on demand, not bundled with this
        app. Matched by system name against the pack's file names. The pack offers several art
        styles; switching styles re-downloads and overwrites your current card art.
      </p>

      {installed?.catalogId ? (
        <p style={{ opacity: 0.7, fontSize: "0.9em" }}>
          Currently installed: <strong>{catalogLabel(installed.catalogId)}</strong>
          {installed.installedAt && ` (installed ${new Date(installed.installedAt).toLocaleString()})`}
        </p>
      ) : (
        <p style={{ opacity: 0.6, fontSize: "0.9em" }}>Not installed yet.</p>
      )}

      <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.5rem" }}>
        <select value={catalogId} onChange={(e) => setCatalogId(e.target.value)} disabled={installingArt}>
          {ART_BOOK_NEXT_CATALOGS.map((c) => (
            <option key={c.id} value={c.id}>
              {c.label}
            </option>
          ))}
        </select>
        <button onClick={installArtPack} disabled={installingArt}>
          {installingArt
            ? "Installing..."
            : installed?.catalogId === catalogId
              ? "Reinstall / Refresh"
              : "Install This Style"}
        </button>
      </div>
      <p style={{ opacity: 0.6, fontSize: "0.85em", marginTop: "0.25rem" }}>
        {ART_BOOK_NEXT_CATALOGS.find((c) => c.id === catalogId)?.description}
      </p>

      {installingArt && artProgress && (
        <p style={{ opacity: 0.7, fontSize: "0.9em" }}>
          {artProgress.processed} / {artProgress.total}
          {artProgress.currentFile ? ` — ${artProgress.currentFile}` : ""}
        </p>
      )}
      {artError && <p style={{ color: "#e05555" }}>{artError}</p>}
      {artResult && (
        <ul>
          {artResult.cancelled && <li style={{ color: "#e0a555" }}>Cancelled partway through</li>}
          <li>{artResult.matched} of {artResult.total} images matched and installed</li>
          <li>{artResult.unmatched} had no matching system</li>
          {artResult.errors.length > 0 && (
            <li style={{ color: "#e0a555" }}>{artResult.errors.length} errors: {artResult.errors.join("; ")}</li>
          )}
        </ul>
      )}
    </div>
  );
}
