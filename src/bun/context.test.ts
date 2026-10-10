import { expect, test } from "bun:test";
import { emptyUsage, type Bee } from "../shared/bee";
import { BeeStore } from "./beeStore";
import { BeeManager } from "./beeManager";
import { applyEvent } from "./applyEvent";
import { turnUsage } from "./engines/codex";
import type { Engine, Runtime, StartOptions } from "./engines/types";
import { handoffBrief } from "./handoff";

function session(): Bee {
  return {
    id: "test",
    role: "worker",
    startedBy: "user",
    title: "Build Hive",
    cwd: "/tmp/hive",
    provider: "claude",
    model: "sonnet",
    access: "edits",
    providerSessionId: "native-session",
    blocks: [{ kind: "user", text: "Build Hive" }],
    busy: false,
    usage: emptyUsage,
    costUsd: 0,
    permissionRequests: [],
    archived: false,
    createdAt: 0,
    updatedAt: 0,
    context: { used: 12000, window: 200000, measuredAt: 0 },
  };
}

test("native compaction preserves transcript and clears only the context reading", () => {
  const original = session();
  const started = applyEvent(original, { type: "compaction", phase: "started" });
  expect(started.busy).toBe(true);
  const completed = applyEvent(started, { type: "compaction", phase: "completed" });
  expect(completed.context).toBeUndefined();
  expect(completed.blocks[0]).toEqual(original.blocks[0]);
  expect(completed.blocks.at(-1)).toEqual({
    kind: "note",
    text: "Context compacted by the provider. Full transcript preserved.",
  });
  const finished = applyEvent(completed, { type: "turn_done", usage: emptyUsage, costUsd: 0 });
  expect(finished.busy).toBe(false);
  expect(finished.blocks).toHaveLength(2);
  expect(original.blocks).toHaveLength(1);
});

test("unconfirmed compaction does not claim success or clear context", () => {
  const bee = applyEvent(
    { ...session(), compacting: true, busy: true },
    { type: "turn_done", usage: emptyUsage, costUsd: 0 },
  );
  expect(bee.compacting).toBe(false);
  expect(bee.context?.used).toBe(12000);
  expect(bee.blocks.at(-1)).toEqual({
    kind: "note",
    text: "The provider finished without confirming compaction. Context may be unchanged.",
  });
});

test("Codex cached input is a subset of input, not additional input", () => {
  const usage = turnUsage(
    { inputTokens: 11000, cachedInputTokens: 8000, outputTokens: 400 },
    { inputTokens: 1000, cachedInputTokens: 500, outputTokens: 100 },
  );
  expect(usage).toEqual({ input: 2500, cacheRead: 7500, output: 300, cacheWrite: 0 });
  expect(usage.input + usage.cacheRead).toBe(10000);
});

test("switching providers clears context and sends a bounded brief only once", async () => {
  const store = new BeeStore(":memory:");
  const bee = session();
  bee.blocks.push({ kind: "text", text: "Completed work. ".repeat(10000) });
  store.save(bee);
  let latest = bee;
  let options: StartOptions | undefined;
  const sent: string[] = [];
  const runtime: Runtime = {
    compact: async () => {},
    refreshContext: async () => {},
    send: (text) => sent.push(text),
    setModel: () => {},
    setEffort: () => {},
    setAccess: () => {},
    interrupt: () => {},
    close: () => {},
  };
  const engine: Engine = {
    id: "claude",
    name: "Claude Code",
    listModels: async () => [],
    start: (opts) => {
      options = opts;
      return runtime;
    },
  };
  const manager = new BeeManager(
    { claude: engine, codex: { ...engine, id: "codex", name: "Codex" }, ollama: { ...engine, id: "ollama" }, opencode: { ...engine, id: "opencode" } },
    store,
    { onBee: (b) => (latest = b), onBeeDeleted: () => {}, onLimits: () => {} },
  );
  manager.switchProvider(bee.id, "codex", "gpt");
  expect(latest.context).toBeUndefined();
  expect(latest.providerSessionId).toBeUndefined();
  expect(latest.blocks).toHaveLength(3);
  manager.send(bee.id, "Continue");
  expect(options?.resumeId).toBeUndefined();
  expect(sent[0]).toContain("[Hive handoff]");
  expect(sent[0].length).toBeLessThan(5000);
  manager.send(bee.id, "Also fix the layout");
  expect(sent[1]).toBe("Also fix the layout");
});

test("handoff file paths cannot grow the brief without a bound", () => {
  const bee = session();
  for (let i = 0; i < 30; i++)
    bee.blocks.push({
      kind: "tool",
      id: String(i),
      name: "Read",
      input: { file_path: "/" + "x".repeat(10000) + i },
    });
  expect(handoffBrief(bee, "Claude Code").length).toBeLessThan(5000);
});

test("compaction waits for native events and does not send a worker completion report", async () => {
  const store = new BeeStore(":memory:");
  const bee = session();
  store.save(bee);
  let latest = bee;
  let options: StartOptions | undefined;
  let reports = 0;
  const delivered: string[] = [];
  const runtime: Runtime = {
    compact: async () => {},
    refreshContext: async () => {},
    send: (text) => delivered.push(text),
    setModel: () => {},
    setEffort: () => {},
    setAccess: () => {},
    interrupt: () => {},
    close: () => {},
  };
  const engine: Engine = {
    id: "claude",
    name: "Claude Code",
    listModels: async () => [],
    start: (opts) => {
      options = opts;
      return runtime;
    },
  };
  const manager = new BeeManager({ claude: engine, codex: { ...engine, id: "codex" }, ollama: { ...engine, id: "ollama" }, opencode: { ...engine, id: "opencode" } }, store, {
    onBee: (b) => (latest = b),
    onBeeDeleted: () => {},
    onLimits: () => {},
    onAttention: () => reports++,
  });
  await manager.compact(bee.id);
  expect(options?.resumeId).toBe("native-session");
  expect(latest.compacting).toBe(true);
  expect(latest.blocks).toHaveLength(1);
  await expect(manager.compact(bee.id)).rejects.toThrow("Wait for the current turn");
  expect(() => manager.send(bee.id, "Continue")).toThrow("Wait for context compaction");
  options?.onEvent({ type: "compaction", phase: "completed" });
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  expect(latest.busy).toBe(false);
  expect(reports).toBe(0);
  await manager.compact(bee.id);
  manager.send(bee.id, "Worker finished its changes", "report");
  expect(delivered).toHaveLength(0);
  options?.onEvent({ type: "compaction", phase: "completed" });
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  expect(delivered).toEqual(["[Hive] Worker finished its changes"]);
  expect(reports).toBe(0);
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  runtime.compact = async () => {
    throw new Error("Native command unavailable");
  };
  await expect(manager.compact(bee.id)).rejects.toThrow("Native command unavailable");
  expect(latest.busy).toBe(false);
  expect(latest.compacting).toBe(false);
});

test("slash commands forward compact instructions, dispatch native commands, and reject unsupported requests", async () => {
  const store = new BeeStore(":memory:");
  const bee = session();
  store.save(bee);
  const compacted: (string | undefined)[] = [];
  const sent: string[] = [];
  let options: StartOptions | undefined;
  const runtime: Runtime = {
    compact: async (instructions) => {
      compacted.push(instructions);
    },
    listCommands: async () => [
      { name: "review", description: "Review changes", aliases: ["check"] },
    ],
    refreshContext: async () => {},
    send: (text) => {
      sent.push(text);
    },
    setModel: () => {},
    setEffort: () => {},
    setAccess: () => {},
    interrupt: () => {},
    close: () => {},
  };
  const engine: Engine = {
    id: "claude",
    name: "Claude Code",
    listModels: async () => [],
    start: (opts) => {
      options = opts;
      return runtime;
    },
  };
  const manager = new BeeManager({ claude: engine, codex: { ...engine, id: "codex" }, ollama: { ...engine, id: "ollama" }, opencode: { ...engine, id: "opencode" } }, store, {
    onBee: () => {},
    onBeeDeleted: () => {},
    onLimits: () => {},
  });
  await manager.submit(bee.id, "/compact Keep the API decisions\nand unfinished tasks");
  expect(compacted).toEqual(["Keep the API decisions\nand unfinished tasks"]);
  expect(sent).toHaveLength(0);
  await expect(manager.submit(bee.id, "/review")).rejects.toThrow("Wait for the current turn");
  options?.onEvent({ type: "compaction", phase: "completed" });
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await manager.submit(bee.id, "/review src/mainview");
  expect(sent).toEqual(["/review src/mainview"]);
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await manager.submit(bee.id, "/check");
  expect(sent.at(-1)).toBe("/check");
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await expect(manager.submit(bee.id, "/unknown")).rejects.toThrow("not available");
  await expect(
    manager.submit(bee.id, "/review", [
      { path: "/tmp/test.png", mediaType: "image/png", name: "test" },
    ]),
  ).rejects.toThrow("Send images separately");
  manager.switchProvider(bee.id, "codex", "gpt");
  await expect(manager.submit(bee.id, "/compact")).rejects.toThrow("establish the new provider");
  manager.send(bee.id, "Continue");
  options?.onEvent({ type: "started", sessionId: "codex-session", model: "gpt" });
  options?.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await expect(manager.submit(bee.id, "/compact Keep decisions")).rejects.toThrow(
    "does not support custom instructions",
  );
  expect(manager.find(bee.id)?.busy).toBe(false);
  await manager.submit(bee.id, "/compact");
  expect(compacted).toEqual(["Keep the API decisions\nand unfinished tasks", undefined]);

  expect(manager.create("/tmp/hive", "claude", "sonnet", { startedBy: "queen" }).access).toBe(
    "auto",
  );
  expect(manager.create("/tmp/hive", "codex", "gpt", { startedBy: "queen" }).access).toBe("auto");
  expect(manager.create("/tmp/hive", "claude", "sonnet").access).toBe("edits");
  expect(manager.create("/tmp/hive", "claude", "opus").effort).toBe("medium");
  expect(manager.create("/tmp/hive", "codex", "gpt-6.1-sol", { startedBy: "queen" }).effort).toBe("medium");
  expect(manager.create("/tmp/hive", "claude", "opus", { effort: "high" }).effort).toBe("high");
  expect(manager.find(bee.id)?.effort).toBe("medium");
});

test("a turn that ends mid-call marks the unfinished tool as stopped", () => {
  const running = applyEvent(session(), { type: "tool_call", id: "t1", name: "Edit", input: {} });
  const done = applyEvent(running, { type: "exited", code: 0 });
  expect(done.blocks.at(-1)).toMatchObject({ kind: "tool", id: "t1", isError: true });
  expect(done.blocks.at(-1)).toHaveProperty("output", "Stopped before it finished.");
});
