import { expect, test } from "bun:test";
import { BeeManager } from "./beeManager";
import { BeeStore } from "./beeStore";
import type { Engine, Runtime, StartOptions } from "./engines/types";

function fixture(provider: "codex" | "claude" | "ollama" = "codex", overrides: Partial<Runtime> = {}) {
  const starts: StartOptions[] = [];
  const sent: string[] = [];
  let closes = 0;
  const runtime: Runtime = {
    compact: async () => {}, refreshContext: async () => {},
    listCommands: async () => [{ name: "example-skill", description: "An example", kind: "skill" }],
    send: (text) => { sent.push(text); }, setModel: () => {}, setEffort: () => {},
    setAccess: () => {}, interrupt: () => {}, close: () => { closes++; }, ...overrides,
  };
  const engine: Engine = {
    id: provider, name: provider,
    listModels: async () => [{ id: "test-model", name: "Test", efforts: ["low", "medium", "high"] }],
    start: (opts) => { starts.push(opts); return { ...runtime }; },
  };
  const store = new BeeStore(":memory:");
  const manager = new BeeManager({ claude: engine, codex: engine, ollama: engine }, store, {
    onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {},
  });
  const bee = manager.create("/private/tmp", provider, "test-model");
  return { manager, engine, bee, store, starts, sent, get closes() { return closes; } };
}

for (const provider of ["codex", "claude", "ollama"] as const) {
  test(`${provider} /clear starts fresh context and preserves saved history`, async () => {
    const f = fixture(provider);
    await f.manager.submit(f.bee.id, "remember this");
    const old = f.starts[0];
    old.onEvent({ type: "started", sessionId: "old-thread", model: "test-model" });
    old.onEvent({ type: "turn_done", usage: { input: 10, output: 2, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
    await f.manager.submit(f.bee.id, "/clear");
    const reset = f.manager.find(f.bee.id)!;
    expect(reset.providerSessionId).toBeUndefined();
    expect(reset.blocks[0]).toMatchObject({ text: "remember this" });
    expect(reset.transcriptStart).toBe(1);
    expect(f.closes).toBe(1);
    old.onEvent({ type: "started", sessionId: "late-old-thread", model: "test-model" });
    expect(f.manager.find(f.bee.id)!.providerSessionId).toBeUndefined();
    await f.manager.submit(f.bee.id, "fresh task");
    expect(f.starts[1].resumeId).toBeUndefined();
    expect(f.sent).toEqual(["remember this", "fresh task"]);
    const restarted = new BeeManager({ claude: f.engine, codex: f.engine, ollama: f.engine }, f.store, {
      onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {},
    });
    expect(restarted.find(f.bee.id)!.transcriptStart).toBe(1);
  });
}

test("a reset cannot interrupt running work; read-only commands reject arguments", async () => {
  const f = fixture();
  await expect(f.manager.submit(f.bee.id, "/status unexpected argument")).rejects.toThrow();
  await f.manager.submit(f.bee.id, "working");
  await expect(f.manager.submit(f.bee.id, "/clear")).rejects.toThrow("Wait");
  expect(f.closes).toBe(0);
});

test("switching local models resumes history with new subprocess settings and rejects busy switches", async () => {
  const f = fixture("ollama");
  await f.manager.submit(f.bee.id, "remember this");
  f.starts[0].onEvent({ type: "started", sessionId: "local-session", model: "test-model" });
  expect(() => f.manager.setModel(f.bee.id, "next-model")).toThrow("finish");
  f.starts[0].onEvent({ type: "turn_done", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  f.manager.setModel(f.bee.id, "next-model");
  expect(f.closes).toBe(1);
  await f.manager.submit(f.bee.id, "continue");
  expect(f.starts[1]).toMatchObject({ model: "next-model", resumeId: "local-session" });
  expect(f.sent).toEqual(["remember this", "continue"]);
});

test("model and effort commands validate catalog values without calling the model", async () => {
  const f = fixture();
  await expect(f.manager.submit(f.bee.id, "/model invalid")).rejects.toThrow("model");
  await expect(f.manager.submit(f.bee.id, "/reasoning ultra")).rejects.toThrow("effort");
  await f.manager.submit(f.bee.id, "/reasoning high");
  expect(f.manager.find(f.bee.id)!.effort).toBe("high");
  expect(f.sent).toHaveLength(0);
  expect(await f.manager.submit(f.bee.id, "/model")).toEqual({ action: "model" });
  expect(await f.manager.submit(f.bee.id, "/diff")).toEqual({ action: "diff" });
});

test("built-ins appear alongside skills, and unknown commands are never sent", async () => {
  const f = fixture();
  const commands = await f.manager.listCommands(f.bee.id);
  expect(commands.map((c) => c.name)).toContain("clear");
  expect(commands.map((c) => c.name)).toContain("model");
  expect(commands.map((c) => c.name)).toContain("example-skill");
  await f.manager.submit(f.bee.id, "/example-skill task");
  expect(f.sent).toEqual(["/example-skill task"]);
});

test("cleared context never returns in a provider-switch handoff", async () => {
  const f = fixture();
  await f.manager.submit(f.bee.id, "old private instructions");
  f.starts[0].onEvent({ type: "started", sessionId: "old", model: "test-model" });
  f.starts[0].onEvent({ type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  await f.manager.submit(f.bee.id, "/clear");
  f.manager.switchProvider(f.bee.id, "claude", "test-model");
  expect(f.manager.find(f.bee.id)!.handoffBrief).not.toContain("old private instructions");
});

test("unsupported terminal commands and typos never become model prompts", async () => {
  const f = fixture();
  await expect(f.manager.submit(f.bee.id, "/vim")).rejects.toThrow("terminal");
  await expect(f.manager.submit(f.bee.id, "/not-a-command")).rejects.toThrow("not available");
  expect(f.sent).toHaveLength(0);
});

test("aliases route to controls and permission values are checked", async () => {
  const f = fixture();
  expect(await f.manager.submit(f.bee.id, "/approvals")).toEqual({ action: "permissions" });
  await f.manager.submit(f.bee.id, "/approvals ask");
  expect(f.manager.find(f.bee.id)!.access).toBe("ask");
  await expect(f.manager.submit(f.bee.id, "/permissions invalid")).rejects.toThrow();
  await f.manager.submit(f.bee.id, "/effort high");
  expect(f.manager.find(f.bee.id)!.effort).toBe("high");
});

test("fresh skill discovery may start a native thread without invalidating the command", async () => {
  const f = fixture("codex", { listCommands: async () => {
    f.starts[0].onEvent({ type: "started", sessionId: "discovered-thread", model: "test-model" });
    return [{ name: "example-skill", description: "Example", kind: "skill" }];
  } });
  await f.manager.submit(f.bee.id, "/example-skill task");
  expect(f.sent).toEqual(["/example-skill task"]);
});

test("a reset during discovery invalidates a pending skill command", async () => {
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  const f = fixture("codex", { listCommands: async () => {
    await gate;
    return [{ name: "example-skill", description: "Example", kind: "skill" }];
  } });
  const pending = f.manager.submit(f.bee.id, "/example-skill task");
  await f.manager.submit(f.bee.id, "/clear");
  release();
  await expect(pending).rejects.toThrow("session changed");
  expect(f.sent).toHaveLength(0);
});

test("review uses the native reviewer and failure releases the busy state", async () => {
  const targets: unknown[] = [];
  const f = fixture("codex", { review: async (target) => {
    targets.push(target);
    throw new Error("review unavailable");
  } });
  await expect(f.manager.submit(f.bee.id, "/review --base main")).rejects.toThrow("review unavailable");
  expect(targets).toEqual([{ type: "baseBranch", branch: "main" }]);
  expect(f.manager.find(f.bee.id)!.busy).toBe(false);
  expect(f.sent).toHaveLength(0);
});

test("fork copies native context into an independent Hive conversation", async () => {
  const f = fixture("codex", { fork: async () => "native-fork" });
  await f.manager.submit(f.bee.id, "first task");
  f.starts[0].onEvent({ type: "started", sessionId: "source-thread", model: "test-model" });
  f.starts[0].onEvent({ type: "turn_done", usage: { input: 1, output: 1, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  const result = await f.manager.submit(f.bee.id, "/fork");
  expect(result?.action).toBe("open");
  if (result?.action !== "open") throw new Error("Expected a fork");
  expect(f.manager.find(result.beeId)!.providerSessionId).toBe("native-fork");
  expect(f.manager.find(result.beeId)!.blocks).toEqual(f.manager.find(f.bee.id)!.blocks);
  expect(f.manager.find(f.bee.id)!.providerSessionId).toBe("source-thread");
});

test("/new retains visible history but excludes it from future handoffs and copy", async () => {
  const f = fixture();
  await f.manager.submit(f.bee.id, "old task");
  f.starts[0].onEvent({ type: "text", text: "old answer" });
  f.starts[0].onEvent({ type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  await f.manager.submit(f.bee.id, "/new new task title");
  expect(f.manager.find(f.bee.id)!.title).toBe("new task title");
  expect(f.manager.find(f.bee.id)!.transcriptStart).toBeUndefined();
  await expect(f.manager.submit(f.bee.id, "/copy")).rejects.toThrow("no completed answer");
  f.manager.switchProvider(f.bee.id, "claude", "test-model");
  expect(f.manager.find(f.bee.id)!.handoffBrief).not.toContain("old task");
});

test("native goal management and rename do not send ordinary model prompts", async () => {
  const calls: string[] = [];
  const f = fixture("codex", {
    goal: async (args) => { calls.push(`goal:${args}`); return "Goal paused."; },
    rename: async (title) => { calls.push(`rename:${title}`); },
  });
  await f.manager.submit(f.bee.id, "task");
  f.starts[0].onEvent({ type: "started", sessionId: "native", model: "test-model" });
  f.starts[0].onEvent({ type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  await f.manager.submit(f.bee.id, "/goal pause");
  await f.manager.submit(f.bee.id, "/rename clearer title");
  expect(calls).toEqual(["goal:pause", "rename:clearer title"]);
  expect(f.manager.find(f.bee.id)!.title).toBe("clearer title");
  expect(f.sent).toEqual(["task"]);
});

test("rewind cuts the chat before a message, including a turn it steered, and keeps a same-thread session", async () => {
  const rewound: string[] = [];
  const f = fixture("codex", { rewind: async (target) => { rewound.push(target.nativeId!); return "thread-1"; } });
  const done = { type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 } as const;
  f.manager.send(f.bee.id, "first");
  const live = f.starts[0];
  live.onEvent({ type: "started", sessionId: "thread-1", model: "test-model" });
  const ids = () => f.manager.find(f.bee.id)!.blocks.flatMap((b) => (b.kind === "user" ? [b.id!] : []));
  live.onEvent({ type: "message_sent", messageId: ids()[0], nativeId: "turn-1" });
  live.onEvent(done);
  f.manager.send(f.bee.id, "second");
  live.onEvent({ type: "message_sent", messageId: ids()[1], nativeId: "turn-2" });
  f.manager.send(f.bee.id, "steer");
  live.onEvent({ type: "message_sent", messageId: ids()[2], nativeId: "turn-2" });
  await expect(f.manager.rewind(f.bee.id, 2)).rejects.toThrow("Stop");
  live.onEvent({ type: "text", text: "answer" });
  live.onEvent(done);

  const message = await f.manager.rewind(f.bee.id, 2);
  expect(message).toEqual({ text: "steer", images: [] });
  expect(rewound).toEqual(["turn-2"]);
  const bee = f.manager.find(f.bee.id)!;
  expect(bee.blocks.map((b) => b.kind === "user" && b.text)).toEqual(["first"]);
  // The thread stayed the same, so the live session goes on.
  expect(f.closes).toBe(0);
  f.manager.send(f.bee.id, "again");
  expect(f.starts).toHaveLength(1);
  expect(f.sent.at(-1)).toBe("again");
});
