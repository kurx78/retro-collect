import { useEffect, useState } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { fetchSystemImage } from "../lib/metadata/screenscraper";
import { BrandIcon, matchBrandIcon } from "./BrandIcons";
import type { System, SystemCategory } from "../types";

const CATEGORY_ICONS: Record<SystemCategory, string> = {
  console: "📺",
  portable: "📟",
  arcade: "🕹️",
  computer: "💻",
};

interface Props {
  system: System & { rom_count: number };
  onSelect: () => void;
}

export default function SystemCard({ system, onSelect }: Props) {
  const [imagePath, setImagePath] = useState(system.image_path);

  useEffect(() => {
    if (imagePath) return;
    let cancelled = false;
    fetchSystemImage(system).then((path) => {
      if (!cancelled && path) setImagePath(path);
    });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [system.id]);

  const brand = imagePath ? null : matchBrandIcon(system.name);

  return (
    <button className="system-card" onClick={onSelect}>
      <div className="system-card-image">
        {imagePath ? (
          <img src={convertFileSrc(imagePath)} alt="" />
        ) : brand ? (
          <div className="system-card-brand">
            <BrandIcon brand={brand} />
          </div>
        ) : (
          <span aria-hidden="true">{CATEGORY_ICONS[system.category]}</span>
        )}
      </div>
      <div className="system-card-name">{system.name}</div>
      <div className="system-card-desc">{system.description}</div>
      <div className="system-card-count">
        {system.rom_count} ROM{system.rom_count === 1 ? "" : "s"}
      </div>
    </button>
  );
}
