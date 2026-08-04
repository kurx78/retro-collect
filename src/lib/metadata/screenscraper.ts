import { fetch } from "@tauri-apps/plugin-http";
import { getDb } from "../db";
import { getSetting } from "../settings";
import { findBestPlatformMatch } from "./matchPlatform";
import { downloadSystemImage } from "./download";
import type { Rom, System } from "../../types";
import type { ScrapedMetadata } from "./types";

// Confirmed against github.com/SaraVieira/screenscraper-js: api.screenscraper.fr (not www.),
// devid/devpassword are mandatory, jeuInfos.php takes `romname` (not `romnom`).
const API_BASE = "https://api.screenscraper.fr/api2";
// Per the same reference: system media is served from a separate host.
const MEDIA_BASE = "https://third.screenscraper.fr/api2";
const SOFTNAME = "RetroCollect";

interface Credentials {
  devid: string;
  devpassword: string;
  ssid: string;
  sspassword: string;
}

async function getCredentials(): Promise<Credentials | null> {
  const [devid, devpassword, ssid, sspassword] = await Promise.all([
    getSetting("screenscraper_devid"),
    getSetting("screenscraper_devpassword"),
    getSetting("screenscraper_ssid"),
    getSetting("screenscraper_sspassword"),
  ]);
  if (!devid || !devpassword || !ssid || !sspassword) return null;
  return { devid, devpassword, ssid, sspassword };
}

export async function hasCredentials(): Promise<boolean> {
  return (await getCredentials()) != null;
}

function authParams(creds: Credentials): Record<string, string> {
  return {
    devid: creds.devid,
    devpassword: creds.devpassword,
    softname: SOFTNAME,
    ssid: creds.ssid,
    sspassword: creds.sspassword,
    output: "json",
  };
}

async function apiGet(path: string, params: Record<string, string>): Promise<any> {
  const creds = await getCredentials();
  if (!creds) throw new Error("Set your ScreenScraper credentials in Settings first.");

  const search = new URLSearchParams({ ...authParams(creds), ...params });
  const res = await fetch(`${API_BASE}/${path}?${search.toString()}`);
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`ScreenScraper request to ${path} failed (${res.status}): ${text.slice(0, 200)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`ScreenScraper returned a non-JSON response from ${path}: ${text.slice(0, 200)}`);
  }
}

interface RegionText {
  region?: string;
  langue?: string;
  text: string;
}

/** ScreenScraper represents most localized fields as an array of {region|langue, text}. */
function pickText(items: RegionText[] | undefined | null, preferred: string[]): string | null {
  if (!Array.isArray(items) || items.length === 0) return null;
  for (const pref of preferred) {
    const found = items.find((i) => i.region === pref || i.langue === pref);
    if (found) return found.text;
  }
  return items[0]?.text ?? null;
}

const REGION_PRIORITY = ["wor", "us", "eu", "ss", "au"];
const LANG_PRIORITY = ["en", "wor", "us", "eu"];

export interface SsPlatform {
  id: number;
  name: string;
  /** ScreenScraper's own category/type label, if the response includes one — best-effort,
   *  the exact field name isn't confirmed against a live response yet. */
  rawType: string | null;
}

let platformsCache: SsPlatform[] | null = null;

async function fetchPlatforms(): Promise<SsPlatform[]> {
  if (platformsCache) return platformsCache;
  const json = await apiGet("systemesListe.php", {});
  const list = json.response?.systemes ?? json.response ?? [];
  if (!Array.isArray(list)) {
    throw new Error("Unexpected ScreenScraper systemesListe.php response shape.");
  }
  platformsCache = list
    .map((s: any) => ({
      id: Number(s.id),
      name: (typeof s.name === "string" && s.name) || (typeof s.nom === "string" && s.nom) || "",
      rawType:
        (typeof s.type === "string" && s.type) ||
        (typeof s.systemetype === "string" && s.systemetype) ||
        (typeof s.category === "string" && s.category) ||
        null,
    }))
    .filter((p) => p.name);
  return platformsCache;
}

export { fetchPlatforms };

export async function resolvePlatformId(system: System): Promise<number | null> {
  if (system.screenscraper_platform_id != null) return system.screenscraper_platform_id;

  const platforms = await fetchPlatforms();
  const match = findBestPlatformMatch(system.name, platforms);
  if (match) {
    const db = await getDb();
    await db.execute("UPDATE systems SET screenscraper_platform_id = ? WHERE id = ?", [match.id, system.id]);
    return match.id;
  }
  return null;
}

function extractCoverArt(medias: any): string | null {
  if (!Array.isArray(medias)) return null;
  const regionOk = (m: any) => !m.region || REGION_PRIORITY.includes(m.region);
  const boxart = medias.find((m: any) => m.type === "box-2D" && regionOk(m)) ?? medias.find((m: any) => m.type === "box-2D");
  return boxart?.url ?? null;
}

/**
 * Looks up a ROM by CRC32 hash (authoritative — no candidate picker needed) with a
 * filename fallback. Returns null (not an error) when ScreenScraper has no match,
 * so callers can fall through to another metadata source.
 */
export async function lookupRom(rom: Rom, system: System): Promise<ScrapedMetadata | null> {
  const platformId = await resolvePlatformId(system);
  if (platformId == null) return null;

  const params: Record<string, string> = {
    systemeid: String(platformId),
    romtype: "rom",
    romname: rom.filename,
    romtaille: String(rom.size_bytes),
  };
  if (rom.crc32_hash) params.crc = rom.crc32_hash.toUpperCase();

  let json: any;
  try {
    json = await apiGet("jeuInfos.php", params);
  } catch (e) {
    if (String(e).includes("(400)") || String(e).includes("(404)")) return null;
    throw e;
  }

  const game = json.response?.jeu;
  if (!game) return null;

  const title = pickText(game.noms, REGION_PRIORITY) ?? rom.title;
  const description = pickText(game.synopsis, LANG_PRIORITY);
  const genre = Array.isArray(game.genres)
    ? game.genres.map((g: any) => pickText(g.noms, LANG_PRIORITY)).filter(Boolean).join(", ") || null
    : null;
  const publisher = typeof game.editeur?.text === "string" ? game.editeur.text : null;
  const dateStr = pickText(game.dates, REGION_PRIORITY);
  const year = dateStr ? parseInt(String(dateStr).slice(0, 4), 10) : NaN;

  return {
    title,
    year: Number.isFinite(year) ? year : null,
    genre,
    publisher,
    description,
    coverArtUrl: extractCoverArt(game.medias),
    source: "screenscraper",
  };
}

/**
 * Fetches a console/system image (not per-game art) to show on the system's library card.
 * Tries a few plausible ScreenScraper media types in order since the exact set available
 * per system isn't documented — falls through silently if none exist for this system.
 */
export async function fetchSystemImage(system: System): Promise<string | null> {
  if (system.image_path) return system.image_path;

  const creds = await getCredentials();
  if (!creds) return null;
  const platformId = await resolvePlatformId(system);
  if (platformId == null) return null;

  const mediaTypes = ["photo", "wheel-hd", "wheel", "logo-monochrome"];
  for (const media of mediaTypes) {
    const params = new URLSearchParams({ ...authParams(creds), systemeid: String(platformId), media });
    const url = `${MEDIA_BASE}/mediaSysteme.php?${params.toString()}`;
    try {
      const path = await downloadSystemImage(url, system.id);
      const db = await getDb();
      await db.execute("UPDATE systems SET image_path = ? WHERE id = ?", [path, system.id]);
      return path;
    } catch {
      // Not available under this media type — try the next one.
    }
  }
  return null;
}

export async function autoScrape(rom: Rom, system: System): Promise<ScrapedMetadata | null> {
  if (!(await hasCredentials())) return null;
  try {
    return await lookupRom(rom, system);
  } catch {
    return null;
  }
}
