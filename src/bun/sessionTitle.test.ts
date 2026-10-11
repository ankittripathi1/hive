import { expect, test } from "bun:test";
import { existsSync } from "node:fs";
import { generateSessionTitle } from "./sessionTitle";
import type { Engine, StartOptions } from "./engines/types";
import { emptyUsage } from "../shared/bee";

function fixture(answer: string) {
  let start: StartOptions | undefined;
  let closed = false;
  let prompt = "";
  const deleted: string[] = [];
  const engine: Engine = {
    id: "codex", name: "Codex", listModels: async () => [],
    deleteSession: async (id) => { deleted.push(id); },
    start: (opts) => {
      start = opts;
      return {
        compact: async () => {}, refreshContext: async () => {}, setModel() {}, setEffort() {}, setAccess() {}, interrupt() {}, close() { closed = true; },
        send(text) {
          prompt = text;
          opts.onEvent({ type: "started", sessionId: "title-session", model: "test-model" });
          opts.onEvent({ type: "text", text: answer });
          opts.onEvent({ type: "turn_done", usage: { ...emptyUsage, output: 10 }, costUsd: 0.01 });
        },
      };
    },
  };
  return { engine, deleted, get start() { return start; }, get closed() { return closed; }, get prompt() { return prompt; } };
}

test("title generation uses an isolated session and includes actual work, with usage accounted", async () => {
  const f = fixture('{"title":"Sidebar resizing and chat scrolling"}');
  const result = await generateSessionTitle(f.engine, { model: "test-model", blocks: [{ kind: "user", text: "Can you fix this?" }, { kind: "text", text: "Fixed sidebar resizing and preserved the chat position." }] }, new AbortController().signal);
  expect(result.title).toBe("Sidebar resizing and chat scrolling");
  expect(result.costUsd).toBe(0.01);
  expect(f.prompt).toContain("preserved the chat position");
  expect(f.start?.ephemeral).toBe(true);
  expect(f.closed).toBe(true);
  expect(f.deleted).toEqual(["title-session"]);
  expect(existsSync(f.start!.cwd)).toBe(false);
});

test("malformed titles are ignored and already-cancelled jobs never start", async () => {
  const f = fixture('{"title":"two\\nlines"}');
  const bee = { model: "test-model", blocks: [] };
  const result = await generateSessionTitle(f.engine, bee, new AbortController().signal);
  expect(result.title).toBeUndefined();
  expect(result.usage.output).toBe(10);
  const cancelled = fixture('{"title":"Not applied"}');
  const controller = new AbortController(); controller.abort();
  await generateSessionTitle(cancelled.engine, bee, controller.signal);
  expect(cancelled.start).toBeUndefined();
});
