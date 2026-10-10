import type { Options } from "@anthropic-ai/claude-agent-sdk";
import { z } from "zod";
import type { Access, ModelInfo } from "../../shared/bee";
import { claudeEngine, startClaudeSession } from "./claude";
import type { Engine, Runtime, StartOptions } from "./types";

export const OLLAMA_URL = "http://localhost:11434";
const modelSchema = z.object({
  name: z.string(), size: z.number(), remote_host: z.string().optional(),
  details: z.object({ parameter_size: z.string().optional(), quantization_level: z.string().optional() }).optional(),
});
const showSchema = z.object({
  capabilities: z.array(z.string()).default([]), remote_host: z.string().optional(), remote_model: z.string().optional(),
  parameters: z.string().optional(),
});

async function request(baseUrl: string, path: string, body?: object, signal?: AbortSignal) {
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/api/${path}`, {
      ...(body ? { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
      signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(5000)]) : AbortSignal.timeout(5000),
    });
  } catch (err) {
    throw new Error(`Couldn’t reach Ollama at ${baseUrl}. Open Ollama or run ollama serve, then refresh. (${err instanceof Error ? err.message : String(err)})`);
  }
  if (!response.ok) {
    const detail = await response.json().catch(() => ({}));
    throw new Error(`Ollama request failed: ${typeof detail.error === "string" ? detail.error : `HTTP ${response.status}`}. Check that the model is downloaded and Ollama is up to date.`);
  }
  return await response.json();
}

async function localToolModel(baseUrl: string, model: string, signal?: AbortSignal) {
  const info = showSchema.parse(await request(baseUrl, "show", { model }, signal));
  if (info.remote_host || info.remote_model || model.includes(":cloud"))
    throw new Error(`${model} is a cloud model. Choose a downloaded local model for Ollama sessions.`);
  if (!info.capabilities.includes("completion") || !info.capabilities.includes("tools"))
    throw new Error(`${model} does not support coding tools. Choose a model with tool support.`);
  return info;
}

// Overrides apply only to this subprocess. The user's Claude login and config stay intact.
export function ollamaOptions(model: string, baseUrl: string): Partial<Options> {
  const env = {
    ANTHROPIC_BASE_URL: baseUrl,
    ANTHROPIC_AUTH_TOKEN: "ollama",
    ANTHROPIC_API_KEY: "",
    CLAUDE_CODE_OAUTH_TOKEN: "",
    CLAUDE_CODE_USE_BEDROCK: "0",
    CLAUDE_CODE_USE_VERTEX: "0",
    CLAUDE_CODE_USE_FOUNDRY: "0",
    ANTHROPIC_DEFAULT_OPUS_MODEL: model,
    ANTHROPIC_DEFAULT_SONNET_MODEL: model,
    ANTHROPIC_DEFAULT_HAIKU_MODEL: model,
    ANTHROPIC_SMALL_FAST_MODEL: model,
    CLAUDE_CODE_SUBAGENT_MODEL: model,
    CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC: "1",
    CLAUDE_CODE_DISABLE_EXPERIMENTAL_BETAS: "1",
    DISABLE_PROMPT_CACHING: "1",
    ENABLE_TOOL_SEARCH: "false",
    ENABLE_CLAUDEAI_MCP_SERVERS: "false",
  };
  return {
    env: { ...process.env, ...env },
    // Flag settings take precedence over env overrides in user/project settings.
    settings: { disableAllHooks: true, autoCompactWindow: 48_000, env },
  };
}

// The cloud permission classifier is unavailable locally. Auto accepts file edits
// and asks for shell commands, using the same policy as Auto-accept edits.
const localAccess = (access: Access): Access => access === "auto" ? "edits" : access;

export function createOllamaEngine(baseUrl = OLLAMA_URL, startSession = startClaudeSession): Engine {
  return {
    id: "ollama", name: "Ollama (local)",
    async listModels(): Promise<ModelInfo[]> {
      const { models } = z.object({ models: z.array(modelSchema) }).parse(await request(baseUrl, "tags"));
      const available = await Promise.all(models
        .filter((m) => !m.remote_host && !m.name.includes(":cloud"))
        .map(async (m): Promise<ModelInfo | undefined> => {
          const info = showSchema.parse(await request(baseUrl, "show", { model: m.name }));
          if (info.remote_host || info.remote_model || !info.capabilities.includes("completion") || !info.capabilities.includes("tools")) return;
          const context = info.parameters?.match(/^num_ctx\s+(\d+)/m)?.[1];
          return {
            id: m.name, name: m.name,
            description: ["Local", m.details?.parameter_size, m.details?.quantization_level, `${(m.size / 1e9).toFixed(1)} GB`, context ? `${Math.round(Number(context) / 1024)}K context configured` : undefined].filter(Boolean).join(" · "),
          };
        }));
      return available.filter((m): m is ModelInfo => !!m).sort((a, b) => a.name.localeCompare(b.name));
    },
    // Hive commands are available; account and terminal commands aren't offered locally.
    listCommands: async () => [],
    deleteSession: claudeEngine.deleteSession,
    start(opts: StartOptions): Runtime {
      let closed = false;
      let runtime: Runtime | undefined;
      const controller = new AbortController();
      const ready = localToolModel(baseUrl, opts.model, controller.signal).then(() => {
        if (closed) return;
        runtime = startSession({
          ...opts, access: localAccess(opts.access), effort: undefined,
          onEvent: (event) => {
            if (closed) return;
            // Claude's model catalog doesn't know local context windows. Do not
            // show its default 200k estimate as Ollama's allocated context.
            if (event.type === "context" || event.type === "limits") return;
            opts.onEvent(event.type === "turn_done" ? { ...event, costUsd: 0 } : event);
          },
        }, ollamaOptions(opts.model, baseUrl));
        return runtime;
      }).catch((err) => {
        if (!closed) {
          opts.onEvent({ type: "text", text: `Ollama: ${err instanceof Error ? err.message : String(err)}` });
          opts.onEvent({ type: "exited", code: 1 });
        }
        return undefined;
      });
      async function active() {
        const session = await ready;
        if (!session || closed) throw new Error("The Ollama session is unavailable. Send another message to reconnect.");
        return session;
      }
      // Turns queued during the capability check retain their original order.
      let sending = Promise.resolve();
      return {
        send(text, images, messageId) {
          sending = sending.then(async () => {
            const session = await ready;
            if (!closed) session?.send(text, images, messageId);
          });
        },
        compact: async (instructions) => (await active()).compact(instructions),
        refreshContext: async () => {},
        fork: async () => (await active()).fork!(),
        rename: async (title) => (await active()).rename!(title),
        rewind: async (target) => (await active()).rewind!(target),
        setModel: (model) => { void ready.then((session) => session?.setModel(model)); },
        setEffort: () => {}, // reasoning controls differ by model; not advertised yet
        setAccess: (access) => { void ready.then((session) => session?.setAccess(localAccess(access))); },
        interrupt() {
          if (runtime) runtime.interrupt();
          else { closed = true; controller.abort(); opts.onEvent({ type: "exited", code: 0 }); }
        },
        close() { closed = true; controller.abort(); runtime?.close(); },
      };
    },
  };
}

export const ollamaEngine = createOllamaEngine();
