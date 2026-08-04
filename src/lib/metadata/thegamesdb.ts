import { fetch } from "@tauri-apps/plugin-http";
import { getDb } from "../db";
import { getSetting } from "../settings";
import { findBestPlatformMatch } from "./matchPlatform";
import type { System } from "../../types";
import type { ScrapedMetadata } from "./types";

const API_BASE = "https://api.thegamesdb.net/v1";
const API_KEY_SETTING = "thegamesdb_api_key";

export async function getApiKey(): Promise<string | null> {
  return getSetting(API_KEY_SETTING);
}

async function apiGet(path: string, params: Record<string, string>): Promise<any> {
  const apiKey = await getApiKey();
  if (!apiKey) throw new Error("Set your TheGamesDB API key in Settings first.");

  const search = new URLSearchParams({ apikey: apiKey, ...params });
  const res = await fetch(`${API_BASE}/${path}?${search.toString()}`);
  if (!res.ok) {
    throw new Error(`TheGamesDB request to ${path} failed (${res.status})`);
  }
  const json = await res.json();
  if (json.code && json.code !== 200) {
    throw new Error(`TheGamesDB error: ${json.status ?? json.code}`);
  }
  return json;
}

interface TgdbPlatform {
  id: number;
  name: string;
}

let platformsCache: TgdbPlatform[] | null = null;

async function fetchPlatforms(): Promise<TgdbPlatform[]> {
  if (platformsCache) return platformsCache;
  const json = await apiGet("Platforms", {});
  const raw = json.data?.platforms ?? {};
  platformsCache = Object.values(raw).map((p: any) => ({ id: p.id, name: p.name }));
  return platformsCache;
}

export async function resolvePlatformId(system: System): Promise<number | null> {
  if (system.tgdb_platform_id != null) return system.tgdb_platform_id;

  const platforms = await fetchPlatforms();
  const match = findBestPlatformMatch(system.name, platforms);

  if (match) {
    const db = await getDb();
    await db.execute("UPDATE systems SET tgdb_platform_id = ? WHERE id = ?", [match.id, system.id]);
    return match.id;
  }
  return null;
}

export interface GameCandidate {
  id: number;
  title: string;
  releaseDate: string | null;
}

export async function searchGames(title: string, platformId: number | null): Promise<GameCandidate[]> {
  const params: Record<string, string> = { name: title };
  if (platformId != null) params["filter[platform]"] = String(platformId);

  const json = await apiGet("Games/ByGameName", params);
  const games = json.data?.games ?? [];
  const candidates: GameCandidate[] = games.map((g: any) => ({
    id: g.id,
    title: g.game_title,
    releaseDate: g.release_date || null,
  }));

  // A wrong/stale cached platform id (or a genuinely unlisted title) can produce
  // zero filtered results even though the game exists — retry once unfiltered
  // rather than silently reporting no matches.
  if (candidates.length === 0 && platformId != null) {
    return searchGames(title, null);
  }
  return candidates;
}

function pickBestCandidate(candidates: GameCandidate[], title: string): GameCandidate | null {
  if (candidates.length === 0) return null;
  const normalize = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const target = normalize(title);
  const exact = candidates.find((c) => normalize(c.title) === target);
  return exact ?? candidates[0];
}

const lookupCache: { genres: Map<number, string> | null; publishers: Map<number, string> | null } = {
  genres: null,
  publishers: null,
};

async function fetchLookup(endpoint: "Genres" | "Publishers"): Promise<Map<number, string>> {
  const json = await apiGet(endpoint, {});
  const key = endpoint.toLowerCase();
  const items = json.data?.[key] ?? {};
  const map = new Map<number, string>();
  for (const id of Object.keys(items)) {
    const entry = items[id];
    map.set(Number(id), entry.name ?? entry.genre_name ?? entry.publisher_name ?? String(id));
  }
  return map;
}

export async function fetchGameDetails(gameId: number): Promise<ScrapedMetadata> {
  if (!lookupCache.genres) lookupCache.genres = await fetchLookup("Genres");
  if (!lookupCache.publishers) lookupCache.publishers = await fetchLookup("Publishers");

  const detailJson = await apiGet("Games/ByGameID", {
    id: String(gameId),
    fields: "publishers,genres,overview",
  });
  const game = detailJson.data?.games?.[0];
  if (!game) throw new Error("Game not found.");

  const genreNames = ((game.genres ?? []) as number[])
    .map((id) => lookupCache.genres!.get(id))
    .filter((v): v is string => Boolean(v));
  const publisherNames = ((game.publishers ?? []) as number[])
    .map((id) => lookupCache.publishers!.get(id))
    .filter((v): v is string => Boolean(v));

  let coverArtUrl: string | null = null;
  try {
    const imgJson = await apiGet("Games/Images", {
      games_id: String(gameId),
      "filter[type]": "boxart",
    });
    const baseUrl = imgJson.data?.base_url?.large ?? imgJson.data?.base_url?.original;
    const images = imgJson.data?.images?.[String(gameId)] ?? [];
    const front = images.find((i: any) => i.side === "front") ?? images[0];
    if (baseUrl && front) coverArtUrl = `${baseUrl}${front.filename}`;
  } catch {
    // Cover art is best-effort; missing artwork shouldn't fail the whole fetch.
  }

  const year = game.release_date ? parseInt(String(game.release_date).slice(0, 4), 10) : NaN;

  return {
    title: game.game_title,
    year: Number.isFinite(year) ? year : null,
    genre: genreNames.length > 0 ? genreNames.join(", ") : null,
    publisher: publisherNames.length > 0 ? publisherNames.join(", ") : null,
    description: game.overview ?? null,
    coverArtUrl,
    source: "thegamesdb",
  };
}

/** Best-effort automated lookup for bulk scraping: searches by title and takes the closest match. */
export async function autoScrape(title: string, system: System): Promise<ScrapedMetadata | null> {
  if (!(await getApiKey())) return null;
  const platformId = await resolvePlatformId(system);
  const candidates = await searchGames(title, platformId);
  const best = pickBestCandidate(candidates, title);
  if (!best) return null;
  return fetchGameDetails(best.id);
}
