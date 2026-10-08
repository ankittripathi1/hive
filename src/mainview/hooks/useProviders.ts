import { useEffect, useState } from "react";
import type { ProviderInfo } from "../../shared/bee";
import { rpc } from "../rpc";

// Providers and their live model lists. Loads once.
export function useProviders() {
  const [providers, setProviders] = useState<ProviderInfo[]>([]);

  useEffect(() => {
    rpc.request.listProviders({}).then(setProviders);
  }, []);

  return providers;
}
