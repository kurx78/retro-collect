import { createContext, useContext, useState, type ReactNode } from "react";

interface Activity {
  label: string;
  /** Called if the user confirms leaving — should stop the activity (e.g. flip a cancel ref). */
  onConfirmLeave: () => void;
}

interface ActivityContextValue {
  activity: Activity | null;
  setActivity: (a: Activity | null) => void;
}

const ActivityContext = createContext<ActivityContextValue | null>(null);

export function ActivityProvider({ children }: { children: ReactNode }) {
  const [activity, setActivity] = useState<Activity | null>(null);
  return <ActivityContext.Provider value={{ activity, setActivity }}>{children}</ActivityContext.Provider>;
}

export function useActivity() {
  const ctx = useContext(ActivityContext);
  if (!ctx) throw new Error("useActivity must be used within ActivityProvider");
  return ctx;
}
