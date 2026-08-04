import { useState } from "react";
import SystemsBrowser from "../components/SystemsBrowser";
import SystemRomList from "../components/SystemRomList";

export default function LibraryView() {
  const [selectedSystemId, setSelectedSystemId] = useState<number | null>(null);

  if (selectedSystemId != null) {
    return <SystemRomList systemId={selectedSystemId} onBack={() => setSelectedSystemId(null)} />;
  }

  return <SystemsBrowser onSelectSystem={setSelectedSystemId} />;
}
