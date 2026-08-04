import { useEffect, useRef, useState } from "react";
import { QueryClient, QueryClientProvider, useQueryClient } from "@tanstack/react-query";
import LibraryView from "./views/LibraryView";
import CollectionsView from "./views/CollectionsView";
import ImportView from "./views/ImportView";
import ScrapeView from "./views/ScrapeView";
import ExportView from "./views/ExportView";
import SettingsView from "./views/SettingsView";
import { summaryHasChanges } from "./lib/import";
import { syncAllFolders } from "./lib/sync";
import { ActivityProvider, useActivity } from "./lib/activityContext";
import { ConfirmProvider, useConfirm } from "./lib/confirmContext";
import { ToastProvider } from "./lib/toastContext";
import FirstLaunchArtPrompt from "./components/FirstLaunchArtPrompt";
import "./App.css";

const queryClient = new QueryClient();

const TABS = [
  { id: "library", label: "Library", view: LibraryView },
  { id: "collections", label: "Collections", view: CollectionsView },
  { id: "import", label: "Import", view: ImportView },
  { id: "scrape", label: "Scrape", view: ScrapeView },
  { id: "export", label: "Export", view: ExportView },
  { id: "settings", label: "Settings", view: SettingsView },
] as const;

type TabId = (typeof TABS)[number]["id"];

function StartupSync() {
  const [banner, setBanner] = useState<string | null>(null);
  const queryClient = useQueryClient();
  const ranRef = useRef(false);

  useEffect(() => {
    if (ranRef.current) return;
    ranRef.current = true;

    syncAllFolders()
      .then(async (result) => {
        if (!summaryHasChanges(result)) return;
        const parts: string[] = [];
        if (result.added > 0) parts.push(`${result.added} new`);
        if (result.updated > 0) parts.push(`${result.updated} updated`);
        if (result.markedMissing > 0) parts.push(`${result.markedMissing} now missing`);
        setBanner(`Synced folders: ${parts.join(", ")}.`);
        await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
        await queryClient.invalidateQueries({ queryKey: ["roms"] });
      })
      .catch(() => {
        // Startup sync is best-effort; failures surface on manual sync instead.
      });
  }, [queryClient]);

  if (!banner) return null;

  return (
    <div className="startup-banner">
      <span>{banner}</span>
      <button onClick={() => setBanner(null)}>Dismiss</button>
    </div>
  );
}

function AppShell() {
  const [activeTab, setActiveTab] = useState<TabId>("library");
  const { activity, setActivity } = useActivity();
  const confirmDialog = useConfirm();
  const ActiveView = TABS.find((t) => t.id === activeTab)?.view ?? LibraryView;

  async function selectTab(tabId: TabId) {
    if (tabId === activeTab) return;
    if (activity) {
      const proceed = await confirmDialog({
        title: "Activity in progress",
        message: `${activity.label} is in progress. Switching tabs will stop it. Continue?`,
        confirmLabel: "Switch Anyway",
      });
      if (!proceed) return;
      activity.onConfirmLeave();
      setActivity(null);
    }
    setActiveTab(tabId);
  }

  return (
    <div className="app-shell">
      <nav className="sidebar">
        <div className="sidebar-title">Retro Collect</div>
        {TABS.map((tab) => (
          <button
            key={tab.id}
            className={tab.id === activeTab ? "nav-item active" : "nav-item"}
            onClick={() => selectTab(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </nav>
      <div style={{ flex: 1, display: "flex", flexDirection: "column", minWidth: 0 }}>
        <StartupSync />
        <main className="content">
          <ActiveView />
        </main>
      </div>
      <FirstLaunchArtPrompt />
    </div>
  );
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <ConfirmProvider>
          <ActivityProvider>
            <AppShell />
          </ActivityProvider>
        </ConfirmProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}

export default App;
