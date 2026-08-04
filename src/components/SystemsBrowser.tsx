import { useQuery } from "@tanstack/react-query";
import { getDb } from "../lib/db";
import SystemCard from "./SystemCard";
import type { System, SystemCategory } from "../types";

interface Props {
  onSelectSystem: (systemId: number) => void;
}

const CATEGORY_LABELS: Record<SystemCategory, string> = {
  console: "Home Console",
  portable: "Portable",
  arcade: "Arcade",
  computer: "Personal Computer",
};

const CATEGORY_ORDER: SystemCategory[] = ["console", "portable", "arcade", "computer"];

export default function SystemsBrowser({ onSelectSystem }: Props) {
  const { data, isLoading, error } = useQuery({
    queryKey: ["systems-with-counts"],
    queryFn: async () => {
      const db = await getDb();
      return db.select<(System & { rom_count: number })[]>(
        `SELECT s.*, COUNT(r.id) as rom_count
         FROM systems s
         LEFT JOIN roms r ON r.system_id = s.id AND r.missing = 0
         GROUP BY s.id
         ORDER BY s.name`,
      );
    },
  });

  if (isLoading) return <p>Loading library...</p>;
  if (error) return <p>Failed to load library: {String(error)}</p>;
  if (!data) return null;

  const populated = data.filter((s) => s.rom_count > 0);
  const totalRoms = populated.reduce((sum, s) => sum + s.rom_count, 0);
  const byCategory = new Map<SystemCategory, (System & { rom_count: number })[]>();
  for (const sys of populated) {
    const list = byCategory.get(sys.category) ?? [];
    list.push(sys);
    byCategory.set(sys.category, list);
  }

  return (
    <div>
      <h2>Library</h2>
      <p>
        {totalRoms} ROM{totalRoms === 1 ? "" : "s"} cataloged across {populated.length} systems.
      </p>

      {populated.length === 0 && (
        <p style={{ opacity: 0.6, marginTop: "2rem" }}>
          No ROMs cataloged yet. Import ROMs from the Import tab to start building your collection.
        </p>
      )}

      {CATEGORY_ORDER.filter((cat) => byCategory.has(cat)).map((cat) => (
        <div className="category-section" key={cat}>
          <div className="category-title">{CATEGORY_LABELS[cat]}</div>
          <div className="system-grid">
            {byCategory.get(cat)!.map((sys) => (
              <SystemCard key={sys.id} system={sys} onSelect={() => onSelectSystem(sys.id)} />
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
