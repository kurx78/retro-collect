import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  installArtBookNext,
  hasSeenFirstLaunchPrompt,
  markFirstLaunchPromptSeen,
  ART_BOOK_NEXT,
  ART_BOOK_NEXT_CATALOGS,
  type ArtPackInstallSummary,
  type ArtPackInstallProgress,
} from "../lib/artPack";

export default function FirstLaunchArtPrompt() {
  const [visible, setVisible] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [progress, setProgress] = useState<ArtPackInstallProgress | null>(null);
  const [result, setResult] = useState<ArtPackInstallSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const queryClient = useQueryClient();

  useEffect(() => {
    hasSeenFirstLaunchPrompt().then((seen) => {
      if (!seen) setVisible(true);
    });
  }, []);

  async function dismiss() {
    await markFirstLaunchPromptSeen();
    setVisible(false);
  }

  async function install() {
    setInstalling(true);
    setError(null);
    try {
      const summary = await installArtBookNext({
        catalogId: ART_BOOK_NEXT_CATALOGS[0].id,
        onProgress: setProgress,
      });
      setResult(summary);
      await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
      await markFirstLaunchPromptSeen();
    } catch (e) {
      setError(String(e));
    } finally {
      setInstalling(false);
      setProgress(null);
    }
  }

  if (!visible) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal" style={{ width: 480 }}>
        {result ? (
          <>
            <h3 style={{ marginTop: 0 }}>Art Pack Installed</h3>
            <p>
              {result.matched} of {result.total} system images installed from {ART_BOOK_NEXT.name}. You can switch
              styles or reinstall anytime from Settings.
            </p>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
              <button onClick={() => setVisible(false)}>Done</button>
            </div>
          </>
        ) : (
          <>
            <h3 style={{ marginTop: 0 }}>Add console card art?</h3>
            <p style={{ opacity: 0.85 }}>
              Retro Collect can show real console art on your Library screen, fetched directly
              from{" "}
              <a href={ART_BOOK_NEXT.url} target="_blank" rel="noreferrer">
                {ART_BOOK_NEXT.name}
              </a>
              's GitHub repo (same approach EmulationStation-DE and Batocera use for their theme
              downloaders — nothing bundled with this app, downloaded to your machine only if you
              say yes). You can change art styles or turn this off later in Settings.
            </p>
            {installing && progress && (
              <p style={{ opacity: 0.7, fontSize: "0.9em" }}>
                {progress.processed} / {progress.total}
                {progress.currentFile ? ` — ${progress.currentFile}` : ""}
              </p>
            )}
            {error && <p style={{ color: "#e05555" }}>{error}</p>}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem", marginTop: "1rem" }}>
              <button onClick={dismiss} disabled={installing}>
                Not Now
              </button>
              <button onClick={install} disabled={installing}>
                {installing ? "Installing..." : "Install Art Pack"}
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
