import { useState } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { importFolder, type ImportSummary } from "../lib/import";
import { listSyncFolders, removeSyncFolder, syncAllFolders } from "../lib/sync";
import { useConfirm } from "../lib/confirmContext";
import { useToast } from "../lib/toastContext";

function SummaryList({ summary }: { summary: ImportSummary }) {
  return (
    <div>
      <ul>
        <li>{summary.added} new ROM{summary.added === 1 ? "" : "s"} added</li>
        <li>{summary.updated} existing ROM{summary.updated === 1 ? "" : "s"} refreshed</li>
        <li>{summary.duplicates} duplicate{summary.duplicates === 1 ? "" : "s"} skipped</li>
        <li>{summary.markedMissing} previously cataloged file{summary.markedMissing === 1 ? "" : "s"} now missing</li>
        <li>{summary.unmatched} file{summary.unmatched === 1 ? "" : "s"} with unrecognized extensions skipped</li>
        <li>
          {summary.ambiguous} file{summary.ambiguous === 1 ? "" : "s"} skipped — extension shared by multiple systems
          and no matching system folder found
        </li>
      </ul>
      {summary.unmatchedExtensions.length > 0 && (
        <p style={{ opacity: 0.6 }}>Unrecognized extensions: {summary.unmatchedExtensions.join(", ")}</p>
      )}
      {summary.ambiguousExtensions.length > 0 && (
        <p style={{ opacity: 0.6 }}>
          Ambiguous extensions: {summary.ambiguousExtensions.join(", ")} — put these files in a folder named after
          their system (e.g. <code>psx/</code>, <code>saturn/</code>, <code>dreamcast/</code>) and rescan.
        </p>
      )}
    </div>
  );
}

export default function ImportView() {
  const [scanning, setScanning] = useState(false);
  const [summary, setSummary] = useState<ImportSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [syncingAll, setSyncingAll] = useState(false);
  const queryClient = useQueryClient();
  const confirmDialog = useConfirm();
  const toast = useToast();

  const foldersQuery = useQuery({
    queryKey: ["sync-folders"],
    queryFn: listSyncFolders,
  });

  async function afterScan() {
    await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
    await queryClient.invalidateQueries({ queryKey: ["sync-folders"] });
  }

  async function runScan(path: string) {
    setScanning(true);
    setError(null);
    setSummary(null);
    try {
      const result = await importFolder(path);
      setSummary(result);
      await afterScan();
    } catch (e) {
      setError(String(e));
    } finally {
      setScanning(false);
    }
  }

  async function pickFolder() {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") {
      await runScan(selected);
    }
  }

  async function syncAll() {
    setSyncingAll(true);
    setError(null);
    setSummary(null);
    try {
      const result = await syncAllFolders();
      setSummary(result);
      await afterScan();
    } catch (e) {
      setError(String(e));
    } finally {
      setSyncingAll(false);
    }
  }

  async function forget(id: number, path: string) {
    const proceed = await confirmDialog({
      title: "Forget Folder",
      message: `Stop syncing "${path}"? Already-cataloged ROMs from it are kept — this only stops future automatic syncs.`,
      confirmLabel: "Forget",
    });
    if (!proceed) return;
    try {
      await removeSyncFolder(id);
      await queryClient.invalidateQueries({ queryKey: ["sync-folders"] });
      toast("Folder forgotten.");
    } catch (e) {
      toast(`Failed to forget folder: ${String(e)}`, "error");
    }
  }

  return (
    <div>
      <h2>Import</h2>
      <p style={{ opacity: 0.7 }}>
        Scan a folder for ROMs. Files are matched to a system by folder name first (e.g. a
        <code>psx/</code> or <code>saturn/</code> folder, including common aliases), falling back to file extension
        when that's unambiguous. Files are hashed to skip duplicates. Every scanned folder is remembered below so you
        can sync it again later without re-browsing.
      </p>

      <button onClick={pickFolder} disabled={scanning || syncingAll}>
        {scanning ? "Scanning..." : "Choose Folder..."}
      </button>

      {error && <p style={{ color: "#e05555" }}>Scan failed: {error}</p>}

      {summary && (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>Scan Results</h3>
          <SummaryList summary={summary} />
        </div>
      )}

      <div style={{ marginTop: "2rem" }}>
        <h3>Synced Folders</h3>
        {foldersQuery.data && foldersQuery.data.length === 0 && (
          <p style={{ opacity: 0.6 }}>No folders synced yet — choose one above to get started.</p>
        )}
        {foldersQuery.data && foldersQuery.data.length > 0 && (
          <>
            <table style={{ maxWidth: 700 }}>
              <thead>
                <tr>
                  <th style={{ textAlign: "left" }}>Folder</th>
                  <th style={{ textAlign: "left" }}>Last Synced</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {foldersQuery.data.map((f) => (
                  <tr key={f.id}>
                    <td>{f.path}</td>
                    <td>{f.last_synced_at ?? "never"}</td>
                    <td>
                      <button onClick={() => runScan(f.path)} disabled={scanning || syncingAll}>
                        Sync
                      </button>{" "}
                      <button onClick={() => forget(f.id, f.path)} disabled={scanning || syncingAll}>
                        Forget
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <button onClick={syncAll} disabled={scanning || syncingAll} style={{ marginTop: "0.75rem" }}>
              {syncingAll ? "Syncing All..." : "Sync All Now"}
            </button>
          </>
        )}
      </div>
    </div>
  );
}
