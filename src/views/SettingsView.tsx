import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { getApiKey } from "../lib/metadata/thegamesdb";
import { getSetting, setSetting } from "../lib/settings";
import { syncSystemsWithScreenScraper, type SyncSummary } from "../lib/metadata/syncSystems";
import ArtPackSettings from "../components/ArtPackSettings";
import { useConfirm } from "../lib/confirmContext";
import { useToast } from "../lib/toastContext";

function useSavedSetting(key: string, initial = "") {
  const [value, setValue] = useState(initial);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getSetting(key).then((v) => {
      setValue(v ?? "");
      setLoading(false);
    });
  }, [key]);

  return { value, setValue, loading };
}

export default function SettingsView() {
  const [tgdbApiKey, setTgdbApiKey] = useState("");
  const [tgdbLoading, setTgdbLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [syncResult, setSyncResult] = useState<SyncSummary | null>(null);
  const [syncError, setSyncError] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const toast = useToast();

  const ssDevId = useSavedSetting("screenscraper_devid");
  const ssDevPassword = useSavedSetting("screenscraper_devpassword");
  const ssUsername = useSavedSetting("screenscraper_ssid");
  const ssPassword = useSavedSetting("screenscraper_sspassword");

  useEffect(() => {
    getApiKey().then((key) => {
      setTgdbApiKey(key ?? "");
      setTgdbLoading(false);
    });
  }, []);

  async function save(key: string, value: string) {
    try {
      await setSetting(key, value.trim());
      toast("Saved.");
    } catch (e) {
      toast(`Failed to save: ${String(e)}`, "error");
    }
  }

  async function runSync() {
    const proceed = await confirmDialog({
      title: "Sync Systems with ScreenScraper",
      message:
        "This rewrites your systems list to mirror ScreenScraper's own list: matched systems get renamed to ScreenScraper's exact name, systems ScreenScraper doesn't have get removed (only if they have no cataloged ROMs), and any systems ScreenScraper has that you don't will be added. Continue?",
      confirmLabel: "Sync",
    });
    if (!proceed) return;
    setSyncing(true);
    setSyncError(null);
    setSyncResult(null);
    try {
      const result = await syncSystemsWithScreenScraper();
      setSyncResult(result);
      await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
    } catch (e) {
      setSyncError(String(e));
    } finally {
      setSyncing(false);
    }
  }

  return (
    <div>
      <h2>Settings</h2>

      <ArtPackSettings />

      <h3 style={{ marginTop: "2rem" }}>ScreenScraper</h3>
      <p style={{ opacity: 0.7, maxWidth: 620 }}>
        Tried first when scraping — matches ROMs by file hash, which is more accurate than a
        title search. Requires two separate things: a free user account (for{" "}
        <strong>Username</strong>/<strong>Password</strong>), and a developer ID/password pair,
        which ScreenScraper issues separately to registered applications — request one from their{" "}
        <a href="https://www.screenscraper.fr" target="_blank" rel="noreferrer">
          screenscraper.fr
        </a>{" "}
        forum. Without a developer ID/password, ScreenScraper lookups will fail and scraping
        falls back to TheGamesDB automatically.
      </p>
      {!ssDevId.loading && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.5rem", maxWidth: 400, marginTop: "0.75rem" }}>
          <label>
            Dev ID
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                value={ssDevId.value}
                onChange={(e) => ssDevId.setValue(e.target.value)}
                style={{ flex: 1 }}
              />
              <button onClick={() => save("screenscraper_devid", ssDevId.value)}>Save</button>
            </div>
          </label>
          <label>
            Dev Password
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                type="password"
                value={ssDevPassword.value}
                onChange={(e) => ssDevPassword.setValue(e.target.value)}
                style={{ flex: 1 }}
              />
              <button onClick={() => save("screenscraper_devpassword", ssDevPassword.value)}>Save</button>
            </div>
          </label>
          <label>
            Username
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                value={ssUsername.value}
                onChange={(e) => ssUsername.setValue(e.target.value)}
                style={{ flex: 1 }}
              />
              <button onClick={() => save("screenscraper_ssid", ssUsername.value)}>Save</button>
            </div>
          </label>
          <label>
            Password
            <div style={{ display: "flex", gap: "0.5rem" }}>
              <input
                type="password"
                value={ssPassword.value}
                onChange={(e) => ssPassword.setValue(e.target.value)}
                style={{ flex: 1 }}
              />
              <button onClick={() => save("screenscraper_sspassword", ssPassword.value)}>Save</button>
            </div>
          </label>
        </div>
      )}

      <div style={{ marginTop: "1rem" }}>
        <button onClick={runSync} disabled={syncing}>
          {syncing ? "Syncing..." : "Sync Systems with ScreenScraper"}
        </button>
        <p style={{ opacity: 0.6, maxWidth: 620, fontSize: "0.9em" }}>
          Rewrites your systems list to exactly mirror ScreenScraper's own system list — same
          count, names, and categories, dropping anything ScreenScraper doesn't recognize
          (unless it already has cataloged ROMs). Requires the Dev ID/Password and Username/
          Password above.
        </p>
        {syncError && <p style={{ color: "#e05555" }}>{syncError}</p>}
        {syncResult && (
          <div>
            <ul>
              <li>{syncResult.matched} systems matched</li>
              <li>{syncResult.renamed} renamed to ScreenScraper's exact name</li>
              <li>{syncResult.addedFromScreenScraper} added from ScreenScraper</li>
              <li>{syncResult.removedEmpty} empty unmatched systems removed</li>
            </ul>
            {syncResult.keptButUnmatched.length > 0 && (
              <p style={{ opacity: 0.7 }}>
                Kept (not in ScreenScraper, but has cataloged ROMs — not auto-removed):{" "}
                {syncResult.keptButUnmatched.map((s) => `${s.name} (${s.romCount})`).join(", ")}
              </p>
            )}
            {syncResult.errors.length > 0 && (
              <p style={{ color: "#e0a555" }}>{syncResult.errors.length} errors: {syncResult.errors.join("; ")}</p>
            )}
          </div>
        )}
      </div>

      <h3 style={{ marginTop: "2rem" }}>TheGamesDB API Key</h3>
      <p style={{ opacity: 0.7, maxWidth: 620 }}>
        Used as a fallback when ScreenScraper isn't configured or has no match. Get a free key by
        creating an account at{" "}
        <a href="https://thegamesdb.net" target="_blank" rel="noreferrer">
          thegamesdb.net
        </a>{" "}
        and generating an API key from your account page.
      </p>
      {!tgdbLoading && (
        <div style={{ display: "flex", gap: "0.5rem", alignItems: "center", marginTop: "0.75rem" }}>
          <input
            type="password"
            value={tgdbApiKey}
            onChange={(e) => setTgdbApiKey(e.target.value)}
            placeholder="Paste your API key..."
            style={{ width: 360 }}
          />
          <button onClick={() => save("thegamesdb_api_key", tgdbApiKey)}>Save</button>
        </div>
      )}
    </div>
  );
}
