import { afterEach, expect, test } from "bun:test";
import { createOllamaEngine, ollamaOptions } from "./ollama";
import type { EngineEvent, Runtime } from "./types";

const servers: ReturnType<typeof Bun.serve>[] = [];
afterEach(() => { for (const server of servers.splice(0)) server.stop(true); });

function server(fetch: (request: Request) => Response | Promise<Response>) {
  const instance = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch });
  servers.push(instance);
  return instance.url.origin;
}

test("discovers installed tool models, excluding embeddings and cloud aliases", async () => {
  const base = server(async (request) => {
    if (new URL(request.url).pathname === "/api/tags") return Response.json({ models: [
      { name: "coder:4b", size: 3_000_000_000, details: { parameter_size: "4B", quantization_level: "Q4_K_M" } },
      { name: "embed:latest", size: 100 }, { name: "big:cloud", size: 100 },
      { name: "remote-alias:latest", size: 100 },
    ] });
    const { model } = await request.json();
    return Response.json(model === "coder:4b" ? { capabilities: ["completion", "tools"], parameters: "num_ctx 65536" }
      : model === "remote-alias:latest" ? { capabilities: ["completion", "tools"], remote_host: "https://ollama.com" }
      : { capabilities: ["embedding"] });
  });
  expect(await createOllamaEngine(base).listModels()).toEqual([
    { id: "coder:4b", name: "coder:4b", description: "Local · 4B · Q4_K_M · 3.0 GB · 64K context configured" },
  ]);
});

test("discovery reports actionable connection errors and can recover", async () => {
  let healthy = false;
  const base = server(() => healthy ? Response.json({ models: [] }) : new Response("down", { status: 503 }));
  const engine = createOllamaEngine(base);
  await expect(engine.listModels()).rejects.toThrow("Ollama");
  healthy = true;
  expect(await engine.listModels()).toEqual([]);
});

test("local runtime routes auxiliary models to Ollama without cloud credentials or auto classifier", () => {
  const options = ollamaOptions("coder:4b", "http://localhost:11434");
  expect(options.env).toMatchObject({
    ANTHROPIC_BASE_URL: "http://localhost:11434", ANTHROPIC_AUTH_TOKEN: "ollama", ANTHROPIC_API_KEY: "",
    ANTHROPIC_DEFAULT_SONNET_MODEL: "coder:4b", ANTHROPIC_DEFAULT_HAIKU_MODEL: "coder:4b",
    CLAUDE_CODE_SUBAGENT_MODEL: "coder:4b", CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
  });
  expect(options.settings).toMatchObject({ env: { ANTHROPIC_BASE_URL: "http://localhost:11434" } });
});

test("startup checks model eligibility before using the coding runtime and reports failures", async () => {
  const base = server(() => Response.json({ capabilities: ["completion", "tools"], remote_host: "https://ollama.com" }));
  let starts = 0;
  const events: EngineEvent[] = [];
  const engine = createOllamaEngine(base, () => { starts++; throw new Error("must not start"); });
  const runtime = engine.start({ cwd: "/private/tmp", model: "remote-alias", access: "ask", onEvent: (e) => events.push(e), askPermission: async () => "deny" });
  runtime.send("hello");
  await Bun.sleep(50);
  expect(starts).toBe(0);
  expect(events).toContainEqual({ type: "exited", code: 1 });
  expect(events.some((e) => e.type === "text" && e.text.includes("local"))).toBe(true);
});

test("local sessions keep tools, zero cloud costs, and map Auto to edit approvals", async () => {
  const base = server(() => Response.json({ capabilities: ["completion", "tools"] }));
  const events: EngineEvent[] = [];
  const sent: string[] = [];
  let access = "";
  const engine = createOllamaEngine(base, (opts) => {
    access = opts.access;
    return { send: (text) => {
      sent.push(text);
      opts.onEvent({ type: "turn_done", usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0 }, costUsd: 2 });
    }, compact: async () => {}, refreshContext: async () => {}, setModel: () => {}, setEffort: () => {},
    setAccess: (next) => { access = next; }, interrupt: () => {}, close: () => {} } satisfies Runtime;
  });
  const runtime = engine.start({ cwd: "/private/tmp", model: "coder:4b", access: "auto", onEvent: (e) => events.push(e), askPermission: async () => "deny" });
  runtime.send("edit this");
  await Bun.sleep(50);
  expect(sent).toEqual(["edit this"]);
  expect(access).toBe("edits");
  expect(events).toContainEqual({ type: "turn_done", usage: { input: 10, output: 5, cacheRead: 0, cacheWrite: 0 }, costUsd: 0 });
  runtime.close();
});

test("stopping during capability discovery never starts or sends to a model", async () => {
  const base = server(() => Response.json({ capabilities: ["completion", "tools"] }));
  let starts = 0;
  const events: EngineEvent[] = [];
  const engine = createOllamaEngine(base, () => { starts++; throw new Error("must not start"); });
  const runtime = engine.start({ cwd: "/private/tmp", model: "coder:4b", access: "ask", onEvent: (e) => events.push(e), askPermission: async () => "deny" });
  runtime.send("do work");
  runtime.interrupt();
  await Bun.sleep(20);
  expect(starts).toBe(0);
  expect(events).toEqual([{ type: "exited", code: 0 }]);
});
