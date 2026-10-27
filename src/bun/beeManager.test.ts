import { afterEach, expect, spyOn, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SkillStore } from "./skills";
import { BeeManager } from "./beeManager";
import { finishActivity } from "./applyEvent";
import { BeeStore } from "./beeStore";
import type { Engine, Runtime, StartOptions } from "./engines/types";
import { emptyUsage } from "../shared/bee";
import type { generateSessionTitle } from "./sessionTitle";

function fixture(provider: "codex" | "claude" | "ollama" = "codex", overrides: Partial<Runtime> = {}, skills?: SkillStore, autoLearn = false, generateTitle: typeof generateSessionTitle = async () => ({ usage: emptyUsage, costUsd: 0 })) {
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
  const manager = new BeeManager({ claude: engine, codex: engine, ollama: engine, opencode: engine }, store, {
    onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {}, autoLearnSkills: () => autoLearn, generateTitle,
  }, skills);
  const bee = manager.create("/private/tmp", provider, "test-model");
  return { manager, engine, bee, store, starts, sent, get closes() { return closes; } };
}

test("activity timing keeps the original model and survives saving and steering", () => {
  const f = fixture();
  f.manager.send(f.bee.id, "first request");
  const first = f.manager.find(f.bee.id)!.blocks[0];
  expect(first).toMatchObject({ activity: { model: "test-model", provider: "codex", startedAt: expect.any(Number) } });
  f.starts[0].onEvent({ type: "text", text: "Checking files" });
  f.manager.setModel(f.bee.id, "another-model");
  f.manager.send(f.bee.id, "also check this");
  expect(f.manager.find(f.bee.id)!.blocks[0]).toMatchObject({ activity: { model: "test-model", finishedAt: expect.any(Number) } });
  f.starts[0].onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  const saved = f.store.loadAll().find((b) => b.id === f.bee.id)!;
  expect(saved.blocks.at(-1)).toMatchObject({ activity: { model: "another-model", finishedAt: expect.any(Number) } });
});

test("streamed text reaches the UI as a growing draft and is saved only once it lands", () => {
  const f = fixture();
  const drafts: string[] = [];
  const saves: number[] = [];
  const manager = new BeeManager({ claude: f.engine, codex: f.engine, ollama: f.engine, opencode: f.engine }, f.store, {
    onBee: (bee) => saves.push(bee.blocks.length), onBeeDeleted: () => {}, onLimits: () => {},
    onDraft: (_, text) => drafts.push(text),
  });
  manager.send(f.bee.id, "hello");
  const run = f.starts.at(-1)!;
  saves.length = 0;
  run.onEvent({ type: "text_delta", text: "Hel" });
  run.onEvent({ type: "text_delta", text: "lo" });
  expect(drafts).toEqual(["Hel", "Hello"]);
  expect(saves).toEqual([]);
  run.onEvent({ type: "text", text: "Hello" });
  expect(drafts.at(-1)).toBe("");
  expect(manager.find(f.bee.id)!.blocks.at(-1)).toMatchObject({ kind: "text", text: "Hello" });
  // The next reply starts from empty, not from the last one.
  run.onEvent({ type: "text_delta", text: "Bye" });
  expect(drafts.at(-1)).toBe("Bye");
});

test("finishing activity leaves an interrupted historical response without an invented duration", () => {
  const old = { kind: "user" as const, text: "old", activity: { startedAt: 100, model: "old-model", provider: "codex" as const } };
  const latest = { kind: "user" as const, text: "new", activity: { startedAt: 1000, model: "new-model", provider: "codex" as const } };
  expect(finishActivity([old, latest], 2000)).toEqual([
    old,
    { ...latest, activity: { ...latest.activity, finishedAt: 2000 } },
  ]);
});

test("response duration includes tool execution and remains exact after reopening", () => {
  const clock = spyOn(Date, "now").mockReturnValue(1000);
  try {
    const f = fixture();
    f.manager.send(f.bee.id, "inspect this");
    clock.mockReturnValue(2000);
    f.starts[0].onEvent({ type: "tool_call", id: "read", name: "Read", input: { file_path: "file.ts" } });
    clock.mockReturnValue(65000);
    f.starts[0].onEvent({ type: "tool_result", id: "read", output: "file contents", isError: false });
    clock.mockReturnValue(66000);
    f.starts[0].onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
    clock.mockReturnValue(900000);
    const reopened = new BeeManager({ claude: f.engine, codex: f.engine, ollama: f.engine, opencode: f.engine }, f.store, {
      onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {},
    });
    expect(reopened.find(f.bee.id)!.blocks[0]).toMatchObject({
      activity: { startedAt: 1000, finishedAt: 66000, model: "test-model", provider: "codex" },
    });
  } finally {
    clock.mockRestore();
  }
});

test("a tool call cut off by an app restart shows as stopped, not running", () => {
  const f = fixture();
  f.manager.send(f.bee.id, "apply the patch");
  f.starts[0].onEvent({ type: "tool_call", id: "apply", name: "Bash", input: { command: "git apply fix.patch" } });
  // Hive quits here, so no turn_done or exited event ever arrives.
  const reopened = new BeeManager({ claude: f.engine, codex: f.engine, ollama: f.engine, opencode: f.engine }, f.store, {
    onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {},
  });
  const bee = reopened.find(f.bee.id)!;
  expect(bee.busy).toBe(false);
  expect(bee.blocks.at(-1)).toMatchObject({ kind: "tool", id: "apply", output: "Stopped before it finished.", isError: true });
});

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
    const restarted = new BeeManager({ claude: f.engine, codex: f.engine, ollama: f.engine, opencode: f.engine }, f.store, {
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

const skillDirs: string[] = [];
afterEach(() => { for (const dir of skillDirs.splice(0)) rmSync(dir, { recursive: true, force: true }); });
function skillStore() {
  const root = mkdtempSync(join(tmpdir(), "hive-manager-skills-"));
  skillDirs.push(root);
  return new SkillStore(root);
}
const skillAnswer = 'Verified using startup logs.\n```hive-skill\n' + JSON.stringify({
  name: "startup-check", description: "Diagnose startup errors", tags: ["startup"], scope: "project",
  content: "## When to use\nStartup errors.\n\n## Procedure\nRead logs before changing configuration.\n\n## Pitfalls\nPreserve the running server.\n\n## Verification\nCheck startup completes.",
}) + '\n```';
const skillDone = { type: "turn_done", usage: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 } as const;

for (const provider of ["claude", "codex", "ollama"] as const) {
  test(`${provider} learns automatically without putting extraction prompts in the visible chat`, async () => {
    const skills = skillStore();
    const f = fixture(provider, {}, skills, true);
    await f.manager.submit(f.bee.id, "Fix startup errors");
    expect(f.sent[0]).not.toContain("short-kebab-name");
    expect(f.sent[0].endsWith("\n\nFix startup errors")).toBe(true);
    const live = f.starts[0];
    live.onEvent({ type: "tool_call", id: "edit", name: "apply_patch", input: {} });
    live.onEvent({ type: "tool_result", id: "edit", output: "applied", isError: false });
    live.onEvent({ type: "tool_call", id: "check", name: "shell", input: {} });
    live.onEvent({ type: "tool_result", id: "check", output: "startup passed", isError: false });
    live.onEvent({ type: "text", text: "Fixed startup and verified it." });
    live.onEvent(skillDone);
    expect(f.starts).toHaveLength(2);
    expect(f.manager.find(f.bee.id)!.busy).toBe(false);
    expect(f.manager.find(f.bee.id)!.blocks.at(-1)).toMatchObject({ kind: "text", text: "Fixed startup and verified it." });
    const learner = f.starts[1];
    expect(learner.model).toBe("test-model");
    expect(learner.cwd).not.toBe(f.bee.cwd);
    expect(await learner.askPermission({} as never, new AbortController().signal)).toBe("deny");
    const proposal = JSON.parse(skillAnswer.match(/hive-skill\n([\s\S]*?)\n```/)![1]);
    learner.onEvent({ type: "text", text: JSON.stringify({ skill: proposal, evidenceToolIds: ["check"] }) });
    learner.onEvent({ ...skillDone, costUsd: 0.25 });
    await Bun.sleep(0);
    const saved = skills.list(f.bee.cwd)[0];
    expect(saved.status).toBe("approved");
    expect(saved.source.evidence).toEqual([{ name: "shell", output: "startup passed" }]);
    expect(f.manager.find(f.bee.id)!.costUsd).toBe(0.25);
    f.manager.switchProvider(f.bee.id, provider === "claude" ? "codex" : "claude", "test-model");
    await f.manager.submit(f.bee.id, "Another startup error");
    expect(f.sent.at(-1)).toContain("Read logs before changing configuration");
    expect(f.sent.at(-1)?.endsWith("\n\nAnother startup error")).toBe(true);
    f.starts.at(-1)!.onEvent(skillDone);
    await f.manager.submit(f.bee.id, "/example-skill task");
    expect(f.sent.at(-1)).toBe("/example-skill task");
  });
}

test("disabled learning and interrupted turns do not start background sessions", async () => {
  for (const enabled of [false, true]) {
    const f = fixture("codex", {}, skillStore(), enabled);
    f.manager.send(f.bee.id, "Fix startup");
    const live = f.starts[0];
    for (const id of ["edit", "check"]) {
      live.onEvent({ type: "tool_call", id, name: "shell", input: {} });
      live.onEvent({ type: "tool_result", id, output: "passed", isError: false });
    }
    live.onEvent({ type: "text", text: "Fixed." });
    if (enabled) f.manager.interrupt(f.bee.id);
    live.onEvent(skillDone);
    expect(f.starts).toHaveLength(1);
  }
});

test("automatic titles summarize a completed reply once and preserve manual renames", async () => {
  let calls = 0;
  const f = fixture("codex", {}, undefined, false, async () => {
    calls++;
    return { title: "Sidebar resizing and scroll position", usage: { ...emptyUsage, output: 4 }, costUsd: 0.01 };
  });
  f.manager.send(f.bee.id, "Can you make these changes?");
  const live = f.starts[0];
  live.onEvent({ type: "text", text: "Improved the sidebar and fixed the chat scroll position." });
  live.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await Bun.sleep(0);
  expect(f.manager.find(f.bee.id)).toMatchObject({ title: "Sidebar resizing and scroll position", autoTitle: false, costUsd: 0.01 });
  await f.manager.submit(f.bee.id, "/rename My sidebar work");
  f.manager.send(f.bee.id, "One more adjustment");
  live.onEvent({ type: "text", text: "Adjusted." });
  live.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await Bun.sleep(0);
  expect(calls).toBe(1);
  expect(f.manager.find(f.bee.id)!.title).toBe("My sidebar work");
});

test("a late title cannot overwrite a manual rename", async () => {
  let finish!: (title: string) => void;
  const pending = new Promise<string>((resolve) => { finish = resolve; });
  const f = fixture("codex", {}, undefined, false, async () => ({ title: await pending, usage: emptyUsage, costUsd: 0 }));
  f.manager.send(f.bee.id, "Fix the layout");
  f.starts[0].onEvent({ type: "text", text: "Adjusted the sidebar." });
  f.starts[0].onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  await f.manager.submit(f.bee.id, "/rename Keep this name");
  finish("Generated sidebar title");
  await Bun.sleep(0);
  expect(f.manager.find(f.bee.id)!.title).toBe("Keep this name");
});

test("conversation topics persist independently and agent tools are scoped to their own conversation", async () => {
  const f = fixture();
  const other = f.manager.create("/private/tmp", "codex", "test-model");
  f.manager.updateTodos(f.bee.id, { action: "add", text: "  Discuss storage choices  " });
  f.manager.send(f.bee.id, "Let's discuss the first topic");
  const tools = f.starts[0].extras!.tools!;
  const read = tools.find((tool) => tool.name === "read_todos")!;
  const update = tools.find((tool) => tool.name === "update_todos")!;
  const [first] = JSON.parse(await read.run({}));
  expect(first.text).toBe("Discuss storage choices");
  await update.run({ change: { action: "add", text: "Compare navigation options" } });
  // A UI addition made between agent reads must survive the agent's next change.
  f.manager.updateTodos(f.bee.id, { action: "add", text: "Remember keyboard shortcuts" });
  await update.run({ change: { action: "check", id: first.id, done: true } });
  const topics = f.manager.find(f.bee.id)!.todos!;
  expect(topics).toHaveLength(3);
  expect(topics[0].done).toBe(true);
  expect(f.manager.find(other.id)!.todos ?? []).toEqual([]);
  expect(f.store.loadAll().find((bee) => bee.id === f.bee.id)!.todos).toEqual(topics);
  expect(f.manager.find(f.bee.id)!.blocks[0]).toMatchObject({ text: "Let's discuss the first topic" });
  expect(f.sent[0]).toContain("Discussion topics".toLowerCase());
  f.manager.updateTodos(f.bee.id, { action: "edit", id: first.id, text: "Revisit storage" });
  f.manager.updateTodos(f.bee.id, { action: "remove", id: first.id });
  expect(() => f.manager.updateTodos(f.bee.id, { action: "check", id: first.id, done: true })).toThrow("removed");
});

test("draft topics move into a saved conversation and invalid changes leave them intact", () => {
  const f = fixture();
  const draft = [{ id: "draft-topic", text: "An undecided idea", done: false }];
  const bee = f.manager.create("/private/tmp", "claude", "test-model", { todos: draft });
  expect(f.store.loadAll().find((saved) => saved.id === bee.id)!.todos).toEqual(draft);
  expect(() => f.manager.updateTodos(bee.id, { action: "add", text: "  " })).toThrow();
  expect(f.manager.find(bee.id)!.todos).toEqual(draft);
});

test("attention covers finished turns and error exits, but not a stop the user asked for", () => {
  const f = fixture();
  const reasons: string[] = [];
  const manager = new BeeManager({ claude: f.engine, codex: f.engine, ollama: f.engine, opencode: f.engine }, f.store, {
    onBee: () => {}, onBeeDeleted: () => {}, onLimits: () => {}, onAttention: (_, reason) => reasons.push(reason),
  });
  manager.send(f.bee.id, "first");
  f.starts.at(-1)!.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  manager.send(f.bee.id, "second");
  f.starts.at(-1)!.onEvent({ type: "exited", code: 1 });
  manager.send(f.bee.id, "third");
  manager.interrupt(f.bee.id);
  f.starts.at(-1)!.onEvent({ type: "exited", code: 1 });
  expect(reasons).toEqual(["turn_done", "failed"]);
});

test("the inbox outcome is kept until seen, and marking it seen keeps the session's time", () => {
  const f = fixture();
  f.manager.send(f.bee.id, "first");
  f.starts.at(-1)!.onEvent({ type: "turn_done", usage: emptyUsage, costUsd: 0 });
  const done = f.manager.find(f.bee.id)!;
  expect(done.lastTurn).toMatchObject({ outcome: "done" });
  f.manager.markSeen(f.bee.id);
  const seen = f.manager.find(f.bee.id)!;
  expect(seen.seenAt).toBeGreaterThanOrEqual(done.lastTurn!.at);
  expect(seen.updatedAt).toBe(done.updatedAt);
  f.manager.send(f.bee.id, "second");
  f.starts.at(-1)!.onEvent({ type: "exited", code: 1 });
  expect(f.manager.find(f.bee.id)!.lastTurn).toMatchObject({ outcome: "failed" });
});
