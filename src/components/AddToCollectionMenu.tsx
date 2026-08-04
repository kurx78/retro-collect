import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { listCollections, addRomToCollection, createCollection } from "../lib/collections";
import { useToast } from "../lib/toastContext";

interface Props {
  romId: number;
}

export default function AddToCollectionMenu({ romId }: Props) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");
  const toast = useToast();

  const collectionsQuery = useQuery({
    queryKey: ["collections"],
    queryFn: listCollections,
    enabled: open,
  });

  async function add(collectionId: number, collectionName: string) {
    try {
      await addRomToCollection(collectionId, romId);
      toast(`Added to "${collectionName}".`);
      setOpen(false);
    } catch (e) {
      toast(`Failed to add: ${String(e)}`, "error");
    }
  }

  async function createAndAdd() {
    if (!newName.trim()) return;
    try {
      const id = await createCollection(newName, "");
      await addRomToCollection(id, romId);
      toast(`Added to new collection "${newName}".`);
      setNewName("");
      setCreating(false);
      setOpen(false);
    } catch (e) {
      toast(`Failed to create collection: ${String(e)}`, "error");
    }
  }

  return (
    <span style={{ position: "relative" }} onClick={(e) => e.stopPropagation()}>
      <button onClick={() => setOpen((v) => !v)}>Add to Collection ▾</button>
      {open && (
        <div className="dropdown-menu">

          {collectionsQuery.data?.map((c) => (
            <div key={c.id} style={{ padding: "0.25rem 0" }}>
              <button style={{ width: "100%", textAlign: "left" }} onClick={() => add(c.id, c.name)}>
                {c.name}
              </button>
            </div>
          ))}
          {collectionsQuery.data && collectionsQuery.data.length === 0 && !creating && (
            <p style={{ opacity: 0.6, fontSize: "0.85em" }}>No collections yet.</p>
          )}
          {!creating && (
            <button onClick={() => setCreating(true)} style={{ marginTop: "0.4rem", width: "100%" }}>
              + New Collection
            </button>
          )}
          {creating && (
            <div style={{ marginTop: "0.4rem", display: "flex", gap: "0.3rem" }}>
              <input
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Name..."
                autoFocus
                style={{ flex: 1 }}
              />
              <button onClick={createAndAdd} disabled={!newName.trim()}>
                Add
              </button>
            </div>
          )}
        </div>
      )}
    </span>
  );
}
