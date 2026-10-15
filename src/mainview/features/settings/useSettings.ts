import { useEffect, useRef, useState } from "react";
import type { Config, SettingsChange } from "../../../shared/config";
import { rpc } from "@/rpc";

// Hive's settings, plus a save that sends changes to Bun. `settings` is null
// until the first load. index.html paints the theme and font from their own
// caches, so nothing waits on this for the first frame.
//
// save() shows the change right away, then keeps the config Bun returns. If
// the save fails, it reloads the real config and throws, so the caller can
// show the error. Only the newest request may change `settings`, so a slow
// older reply never overwrites a newer change.
export function useSettings() {
  const [settings, setSettings] = useState<Config | null>(null);
  const generation = useRef(0);

  useEffect(() => {
    const current = ++generation.current;
    rpc.request
      .getSettings({})
      .then((config) => {
        if (current === generation.current) setSettings(config);
      })
      .catch((err) => console.error("Couldn't load settings:", err));
  }, []);

  const save = async (change: SettingsChange): Promise<void> => {
    const current = ++generation.current;
    setSettings((prev) => (prev ? { ...prev, ...change } : prev));
    try {
      const config = await rpc.request.saveSettings(change);
      if (current === generation.current) setSettings(config);
    } catch (err) {
      const config = await rpc.request.getSettings({}).catch(() => null);
      if (config && current === generation.current) setSettings(config);
      throw err;
    }
  };

  return { settings, save };
}
