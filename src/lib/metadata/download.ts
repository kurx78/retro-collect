import { fetch } from "@tauri-apps/plugin-http";

async function downloadImage(url: string, subfolder: string, filename: string): Promise<string> {
  const { appDataDir, join } = await import("@tauri-apps/api/path");
  const { mkdir, writeFile, exists } = await import("@tauri-apps/plugin-fs");

  const res = await fetch(url);
  if (!res.ok) throw new Error(`Image download failed (${res.status})`);
  const bytes = new Uint8Array(await res.arrayBuffer());

  const dataDir = await appDataDir();
  const dir = await join(dataDir, subfolder);
  if (!(await exists(dir))) {
    await mkdir(dir, { recursive: true });
  }
  const ext = url.split(".").pop()?.split("?")[0] || "jpg";
  const filePath = await join(dir, `${filename}.${ext}`);
  await writeFile(filePath, bytes);
  return filePath;
}

export async function downloadCoverArt(url: string, romId: number): Promise<string> {
  return downloadImage(url, "covers", String(romId));
}

export async function downloadSystemImage(url: string, systemId: number): Promise<string> {
  return downloadImage(url, "system-images", String(systemId));
}
