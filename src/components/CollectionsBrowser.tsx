import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { listCollections, createCollection } from "../lib/collections";
import { useToast } from "../lib/toastContext";

interface Props {
  onSelectCollection: (id: number) => void;
}

export default function CollectionsBrowser({ onSelectCollection }: Props) {
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const queryClient = useQueryClient();
  const toast = useToast();

  const collectionsQuery = useQuery({
    queryKey: ["collections"],
    queryFn: listCollections,
  });

  async function submitCreate() {
    if (!name.trim()) return;
    try {
      const id = await createCollection(name, description);
      setName("");
      setDescription("");
      setCreating(false);
      await queryClient.invalidateQueries({ queryKey: ["collections"] });
      onSelectCollection(id);
    } catch (e) {
      toast(`Failed to create collection: ${String(e)}`, "error");
    }
  }

  return (
    <div>
      <h2>Collections</h2>
      <p style={{ opacity: 0.7 }}>Group ROMs across systems into custom sets — favorites, couch co-op, a themed marathon, whatever you want.</p>

      {!creating && <button onClick={() => setCreating(true)}>New Collection</button>}

      {creating && (
        <div style={{ marginTop: "0.75rem", maxWidth: 420 }}>
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} style={{ width: "100%" }} autoFocus />
          </label>
          <label style={{ display: "block", marginTop: "0.5rem" }}>
            Description (optional)
            <input value={description} onChange={(e) => setDescription(e.target.value)} style={{ width: "100%" }} />
          </label>
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.5rem" }}>
            <button onClick={submitCreate} disabled={!name.trim()}>
              Create
            </button>
            <button
              onClick={() => {
                setCreating(false);
                setName("");
                setDescription("");
              }}
            >
              Cancel
            </button>
          </div>
        </div>
      )}

      {collectionsQuery.isLoading && <p>Loading...</p>}
      {collectionsQuery.data && collectionsQuery.data.length === 0 && !creating && (
        <p style={{ opacity: 0.6, marginTop: "1.5rem" }}>No collections yet — create one above.</p>
      )}

      {collectionsQuery.data && collectionsQuery.data.length > 0 && (
        <div className="system-grid" style={{ marginTop: "1.5rem" }}>
          {collectionsQuery.data.map((c) => (
            <button key={c.id} className="system-card" onClick={() => onSelectCollection(c.id)}>
              <div className="system-card-name">{c.name}</div>
              {c.description && <div className="system-card-desc">{c.description}</div>}
              <div className="system-card-count">
                {c.rom_count} ROM{c.rom_count === 1 ? "" : "s"}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
