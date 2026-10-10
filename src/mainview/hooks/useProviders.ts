import { useEffect, useState } from "react";
import type { ProviderInfo } from "../../shared/bee";
import { onProvidersUpdated, refreshProviders } from "../rpc";

// Keep every picker in sync when installed models are refreshed.
export function useProviders() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);

  useEffect(() => {
    const unsubscribe = onProvidersUpdated(setProviders);
    void refreshProviders().catch(console.error);
    return unsubscribe;
  }, []);

  return providers;
}
