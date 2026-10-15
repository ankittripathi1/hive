import { useEffect, useState } from "react";
import type { Config, SettingsChange } from "../../../shared/config";
import { rpc } from "@/rpc";

// Hive's settings, plus a save that sends changes to Bun and keeps the
// returned config. `settings` is null until it loads.
export function useSettings() {
  const [settings, setSettings] = useState<Config | null>(null);

  useEffect(() => {
    rpc.request.getSettings({}).then(setSettings);
  }, []);

  return {
    settings,
    save: (change: SettingsChange) => rpc.request.saveSettings(change).then(setSettings),
  };
}
