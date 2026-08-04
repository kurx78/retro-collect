import { useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { convertFileSrc } from "@tauri-apps/api/core";
import { getDb } from "../lib/db";
import { bulkScrape, type BulkScrapeProgress, type ScrapeResultEntry } from "../lib/metadata/scrape";
import { useActivity } from "../lib/activityContext";
import type { System, SystemCategory } from "../types";

const CATEGORY_LABELS: Record<SystemCategory, string> = {
  console: "Home Console",
  portable: "Portable",
  arcade: "Arcade",
  computer: "Personal Computer",
};
const CATEGORY_ORDER: SystemCategory[] = ["console", "portable", "arcade", "computer"];

const SOURCE_LABELS: Record<NonNullable<ScrapeResultEntry["source"]>, string> = {
  screenscraper: "ScreenScraper",
  thegamesdb: "TheGamesDB",
};

function ResultRow({ entry }: { entry: ScrapeResultEntry }) {
  return (
    <li style={{ display: "flex", gap: "0.6rem", alignItems: "center", padding: "0.4rem 0", borderBottom: "1px solid rgba(128,128,128,0.15)" }}>
      <div style={{ width: 32, height: 32, flexShrink: 0, borderRadius: 3, overflow: "hidden", background: "rgba(128,128,128,0.15)" }}>
        {entry.coverArtPath && <img src={convertFileSrc(entry.coverArtPath)} alt="" style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      </div>
      <div style={{ flex: 1, minWidth: 0 }}>
        {entry.found ? (
          <>
            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {entry.resultTitle ?? entry.originalTitle}
            </div>
            <div style={{ fontSize: "0.8em", opacity: 0.6 }}>
              {[entry.genre, entry.publisher, entry.year].filter(Boolean).join(" · ") || "no extra metadata"}
              {entry.source && ` — via ${SOURCE_LABELS[entry.source]}`}
            </div>
          </>
        ) : (
          <>
            <div style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{entry.originalTitle}</div>
            <div style={{ fontSize: "0.8em", color: entry.errorMessage ? "#e05555" : undefined, opacity: entry.errorMessage ? 1 : 0.6 }}>
              {entry.errorMessage ? `Error: ${entry.errorMessage}` : "Not found"}
            </div>
          </>
        )}
      </div>
    </li>
  );
}

export default function ScrapeView() {
  const [selected, setSelected] = useState<Set<number>>(new Set());
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<BulkScrapeProgress | null>(null);
  const [result, setResult] = useState<BulkScrapeProgress | null>(null);
  const [results, setResults] = useState<ScrapeResultEntry[]>([]);
  const cancelRef = useRef(false);
  const queryClient = useQueryClient();
  const { setActivity } = useActivity();

  const systemsQuery = useQuery({
    queryKey: ["systems-with-counts"],
    queryFn: async () => {
      const db = await getDb();
      return db.select<(System & { rom_count: number })[]>(
        `SELECT s.*, COUNT(r.id) as rom_count
         FROM systems s
         LEFT JOIN roms r ON r.system_id = s.id AND r.missing = 0
         GROUP BY s.id
         HAVING rom_count > 0
         ORDER BY s.name`,
      );
    },
  });

  function toggle(id: number) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function selectAll() {
    setSelected(new Set((systemsQuery.data ?? []).map((s) => s.id)));
  }

  function selectNone() {
    setSelected(new Set());
  }

  async function start() {
    setRunning(true);
    setResult(null);
    setResults([]);
    cancelRef.current = false;
    setActivity({
      label: "Scraping ROMs",
      onConfirmLeave: () => {
        cancelRef.current = true;
      },
    });

    const finalProgress = await bulkScrape({
      systemIds: Array.from(selected),
      onProgress: setProgress,
      onResult: (entry) => setResults((prev) => [entry, ...prev].slice(0, 200)),
      shouldCancel: () => cancelRef.current,
    });

    setResult(finalProgress);
    setRunning(false);
    setActivity(null);
    await queryClient.invalidateQueries({ queryKey: ["roms"] });
    await queryClient.invalidateQueries({ queryKey: ["systems-with-counts"] });
  }

  function cancel() {
    cancelRef.current = true;
  }

  const byCategory = new Map<SystemCategory, (System & { rom_count: number })[]>();
  for (const sys of systemsQuery.data ?? []) {
    const list = byCategory.get(sys.category) ?? [];
    list.push(sys);
    byCategory.set(sys.category, list);
  }

  const selectedRomCount = (systemsQuery.data ?? [])
    .filter((s) => selected.has(s.id))
    .reduce((sum, s) => sum + s.rom_count, 0);

  return (
    <div>
      <h2>Scrape Metadata</h2>
      <p style={{ opacity: 0.7, maxWidth: 640 }}>
        Select one or more systems and fetch metadata (genre, publisher, year, description, cover
        art) for every cataloged ROM in them. ScreenScraper is tried first (matched by file
        hash — more accurate), falling back to TheGamesDB by title when ScreenScraper has no
        match or isn't configured. Configure credentials for either or both in Settings.
      </p>

      {systemsQuery.isLoading && <p>Loading systems...</p>}

      {systemsQuery.data && systemsQuery.data.length === 0 && (
        <p style={{ opacity: 0.6 }}>No cataloged ROMs yet — import some first.</p>
      )}

      {!running && !result && systemsQuery.data && systemsQuery.data.length > 0 && (
        <>
          <div style={{ display: "flex", gap: "0.5rem", margin: "1rem 0" }}>
            <button onClick={selectAll}>Select All</button>
            <button onClick={selectNone}>Select None</button>
          </div>

          {CATEGORY_ORDER.filter((cat) => byCategory.has(cat)).map((cat) => (
            <div className="category-section" key={cat}>
              <div className="category-title">{CATEGORY_LABELS[cat]}</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                {byCategory.get(cat)!.map((sys) => (
                  <label key={sys.id} style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                    <input type="checkbox" checked={selected.has(sys.id)} onChange={() => toggle(sys.id)} />
                    {sys.name} ({sys.rom_count})
                  </label>
                ))}
              </div>
            </div>
          ))}

          <button onClick={start} disabled={selected.size === 0} style={{ marginTop: "1rem" }}>
            Start Scraping {selected.size > 0 ? `(${selectedRomCount} ROMs)` : ""}
          </button>
        </>
      )}

      {running && progress && (
        <div style={{ marginTop: "1.5rem" }}>
          <p>
            Scraping {progress.processed} / {progress.total} — {progress.currentTitle}
          </p>
          <div style={{ background: "rgba(128,128,128,0.2)", borderRadius: 6, height: 10, overflow: "hidden" }}>
            <div
              style={{
                width: `${progress.total > 0 ? (progress.processed / progress.total) * 100 : 0}%`,
                background: "#396cd8",
                height: "100%",
              }}
            />
          </div>
          <button onClick={cancel} style={{ marginTop: "0.75rem" }}>
            Cancel
          </button>
        </div>
      )}

      {result && (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>Scrape Complete</h3>
          <ul>
            <li>{result.processed} of {result.total} ROMs processed</li>
            <li>{result.matchedScreenscraper} matched via ScreenScraper</li>
            <li>{result.matchedThegamesdb} matched via TheGamesDB</li>
            <li>{result.unmatched} unmatched</li>
          </ul>
          <button onClick={() => setResult(null)}>Scrape More</button>
        </div>
      )}

      {results.length > 0 && (
        <div style={{ marginTop: "1.5rem" }}>
          <h3>Results</h3>
          <ul style={{ maxHeight: 420, overflowY: "auto", maxWidth: 560 }}>
            {results.map((entry) => (
              <ResultRow key={entry.romId} entry={entry} />
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
