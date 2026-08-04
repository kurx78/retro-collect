export type SystemCategory = "console" | "portable" | "arcade" | "computer";

export interface System {
  id: number;
  name: string;
  short_name: string;
  folder_name: string;
  extensions: string;
  category: SystemCategory;
  description: string;
  tgdb_platform_id: number | null;
  screenscraper_platform_id: number | null;
  image_path: string | null;
  aliases: string;
}

export interface Rom {
  id: number;
  system_id: number;
  file_path: string;
  filename: string;
  size_bytes: number;
  crc32_hash: string | null;
  title: string;
  region: string | null;
  year: number | null;
  genre: string | null;
  publisher: string | null;
  description: string | null;
  cover_art_path: string | null;
  added_at: string;
  last_seen_at: string;
  missing: 0 | 1;
}

export interface Collection {
  id: number;
  name: string;
  description: string | null;
  created_at: string;
}

export interface SyncFolder {
  id: number;
  path: string;
  last_synced_at: string | null;
}
