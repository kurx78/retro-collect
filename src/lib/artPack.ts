import { fetch } from "@tauri-apps/plugin-http";
import { getDb } from "./db";
import { getSetting, setSetting } from "./settings";
import { buildSystemNameIndex, normalizeKey } from "./systemMatch";
import { downloadSystemImage } from "./metadata/download";
import type { System } from "../types";

export const ART_BOOK_NEXT = {
  name: "Art Book Next",
  repo: "anthonycaccese/art-book-next-es-de",
  url: "https://github.com/anthonycaccese/art-book-next-es-de",
  basePath: "_inc/systems",
};

export interface ArtPackCatalog {
  id: string;
  label: string;
  description: string;
}

// Confirmed against the repo's _inc/systems/ directory listing.
export const ART_BOOK_NEXT_CATALOGS: ArtPackCatalog[] = [
  { id: "artwork", label: "Artwork (Default)", description: "The pack's standard system art style." },
  { id: "artwork-circuit", label: "Circuit", description: "Circuit-board themed system art." },
  { id: "artwork-noir", label: "Noir", description: "High-contrast black & white style." },
  { id: "artwork-outline", label: "Outline", description: "Minimal outline/line-art style." },
  { id: "artwork-screenshots", label: "Screenshots", description: "System art built around in-game screenshots." },
  { id: "logos", label: "Logos", description: "Flat system logo marks (SVG)." },
];

const INSTALLED_CATALOG_KEY = "art_pack_installed_catalog";
const INSTALLED_AT_KEY = "art_pack_installed_at";
const FIRST_LAUNCH_PROMPT_KEY = "art_pack_first_launch_prompt_shown";

export interface InstalledArtPackState {
  catalogId: string | null;
  installedAt: string | null;
}

export async function getInstalledArtPackState(): Promise<InstalledArtPackState> {
  const [catalogId, installedAt] = await Promise.all([
    getSetting(INSTALLED_CATALOG_KEY),
    getSetting(INSTALLED_AT_KEY),
  ]);
  return { catalogId, installedAt };
}

export async function hasSeenFirstLaunchPrompt(): Promise<boolean> {
  return (await getSetting(FIRST_LAUNCH_PROMPT_KEY)) === "true";
}

export async function markFirstLaunchPromptSeen(): Promise<void> {
  await setSetting(FIRST_LAUNCH_PROMPT_KEY, "true");
}

interface GitHubContentEntry {
  name: string;
  type: string;
  download_url: string | null;
}

export interface ArtPackInstallSummary {
  catalogId: string;
  total: number;
  matched: number;
  unmatched: number;
  cancelled: boolean;
  errors: string[];
}

export interface ArtPackInstallProgress {
  processed: number;
  total: number;
  currentFile: string;
}

export interface InstallArtBookNextOptions {
  catalogId: string;
  onProgress?: (p: ArtPackInstallProgress) => void;
  shouldCancel?: () => boolean;
}

/**
 * Installs system card art the same way ES-DE's and Batocera's theme downloaders work:
 * fetches image files directly from the pack author's own GitHub repo, at the user's
 * explicit request, into local app data — never bundled with or redistributed by this app.
 */
export async function installArtBookNext(opts: InstallArtBookNextOptions): Promise<ArtPackInstallSummary> {
  const db = await getDb();
  const systems = await db.select<System[]>("SELECT * FROM systems");
  const index = buildSystemNameIndex(systems);

  const listUrl = `https://api.github.com/repos/${ART_BOOK_NEXT.repo}/contents/${ART_BOOK_NEXT.basePath}/${opts.catalogId}`;
  const res = await fetch(listUrl);
  if (!res.ok) {
    throw new Error(`Failed to list art pack contents (${res.status}). GitHub's API is rate-limited for anonymous requests — try again in a bit.`);
  }
  const entries = (await res.json()) as GitHubContentEntry[];
  const imageFiles = entries.filter((e) => e.type === "file" && /\.(png|jpg|jpeg|svg)$/i.test(e.name) && e.download_url);

  const summary: ArtPackInstallSummary = {
    catalogId: opts.catalogId,
    total: imageFiles.length,
    matched: 0,
    unmatched: 0,
    cancelled: false,
    errors: [],
  };

  for (const file of imageFiles) {
    if (opts.shouldCancel?.()) {
      summary.cancelled = true;
      break;
    }

    opts.onProgress?.({
      processed: summary.matched + summary.unmatched + summary.errors.length,
      total: imageFiles.length,
      currentFile: file.name,
    });

    const baseName = file.name.replace(/\.[^.]+$/, "");
    const system = index.get(normalizeKey(baseName));
    if (!system) {
      summary.unmatched++;
      continue;
    }
    try {
      const path = await downloadSystemImage(file.download_url as string, system.id);
      await db.execute("UPDATE systems SET image_path = ? WHERE id = ?", [path, system.id]);
      summary.matched++;
    } catch (e) {
      summary.errors.push(`${file.name}: ${String(e)}`);
    }
  }

  opts.onProgress?.({ processed: summary.matched + summary.unmatched + summary.errors.length, total: imageFiles.length, currentFile: "" });

  if (!summary.cancelled) {
    await setSetting(INSTALLED_CATALOG_KEY, opts.catalogId);
    await setSetting(INSTALLED_AT_KEY, new Date().toISOString());
  }

  return summary;
}
