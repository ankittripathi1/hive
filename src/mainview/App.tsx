import { useState } from "react";
import { BeeHeader } from "@/components/BeeHeader";
import { StatsBar } from "@/components/StatsBar";
import { Transcript } from "@/components/Transcript";
import { Composer } from "@/components/Composer";
import { useBee } from "@/hooks/useBee";

export default function App() {
  const [cwd, setCwd] = useState("/Users/ankittripathi/Developer/hive");
  const [model, setModel] = useState("haiku");
  const bee = useBee();

  return (
    <div className="flex h-screen flex-col bg-background text-foreground">
      <BeeHeader
        cwd={cwd}
        model={model}
        running={bee.running}
        onCwdChange={setCwd}
        onModelChange={setModel}
        onStop={bee.stop}
      />
      <StatsBar usage={bee.usage} costUsd={bee.costUsd} />
      <Transcript events={bee.events} />
      <Composer
        placeholder={bee.running ? "Steer the bee..." : "Give the bee a task..."}
        onSubmit={(text) => (bee.running ? bee.steer(text) : bee.start(cwd, model, text))}
      />
    </div>
  );
}
