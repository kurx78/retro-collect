import { useState } from "react";
import CollectionsBrowser from "../components/CollectionsBrowser";
import CollectionDetail from "../components/CollectionDetail";

export default function CollectionsView() {
  const [selectedId, setSelectedId] = useState<number | null>(null);

  if (selectedId != null) {
    return <CollectionDetail collectionId={selectedId} onBack={() => setSelectedId(null)} />;
  }

  return <CollectionsBrowser onSelectCollection={setSelectedId} />;
}
