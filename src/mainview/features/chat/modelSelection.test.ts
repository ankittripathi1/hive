import { expect, test } from "bun:test";
import { modelSelectionBlockedReason } from "./modelSelection";
import type { ProviderId } from "../../../shared/bee";

const providers: ProviderId[] = ["claude", "codex", "ollama", "opencode"];

test("idle sessions can choose any provider", () => {
  for (const current of providers) {
    for (const next of providers) expect(modelSelectionBlockedReason(current, next, false)).toBeUndefined();
  }
});

test("running sessions can change cloud models but cannot switch providers", () => {
  for (const current of providers) {
    for (const next of providers) {
      const reason = modelSelectionBlockedReason(current, next, true);
      if (current !== next) expect(reason).toContain("provider");
      else if (current === "ollama") expect(reason).toContain("local model");
      else expect(reason).toBeUndefined();
    }
  }
});
