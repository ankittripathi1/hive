import { useState } from "react";
import { BeeHeader } from "@/components/BeeHeader";
import { StatsBar } from "@/components/StatsBar";
import { Transcript } from "@/components/Transcript";
import { Composer } from "@/components/Composer";
import { useBees } from "@/hooks/useBees";
import { useProviders } from "@/hooks/useProviders";
import { rpc } from "./rpc";
import type { ProviderId } from "../shared/bee";

export default function App() {
  const providers = useProviders();
  const bees = useBees();
  const [beeId, setBeeId] = useState<string | null>(null);

  // Choices for the next new bee. Once a bee exists, its own record wins.
  const [cwd, setCwd] = useState("/Users/ankittripathi/Developer/hive");
  const [provider, setProvider] = useState<ProviderId>("claude");
  const [model, setModel] = useState("sonnet");

  const bee = beeId ? bees[beeId] : undefined;

  // The first message creates the bee. Later messages go to it, even mid-turn.
  async function submit(text: string) {
    let id = beeId;
    if (!id) {
      id = (await rpc.request.createBee({ cwd, provider, model })).id;
      setBeeId(id);
    }
    await rpc.request.sendMessage({ beeId: id, text });
  }

  function changeModel(next: string) {
    setModel(next);
    if (beeId) rpc.request.setModel({ beeId, model: next });
  }

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <BeeHeader
        bee={bee}
        providers={providers}
        cwd={cwd}
        provider={provider}
        model={model}
        onCwdChange={setCwd}
        onProviderChange={setProvider}
        onModelChange={changeModel}
        onStop={() => beeId && rpc.request.interrupt({ beeId })}
      />
      <StatsBar bee={bee} />
      <Transcript blocks={bee?.blocks ?? []} />
      <Composer placeholder={bee?.busy ? "Steer the bee..." : "Message the bee..."} onSubmit={submit} />
    </div>
  );
}
