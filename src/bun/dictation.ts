import { join } from "node:path";
import { PATHS } from "electrobun/main";
import type { DictationEvent, DictationLanguage, SpeechModelStatus } from "../shared/config";

// The speech helper built from src/native/dictation.swift by
// scripts/build-dictation.sh and copied into the app by electrobun.config.ts.
const HELPER = join(PATHS.RESOURCES_FOLDER, "app/native/hive-dictation");

// One JSON object per line from the helper's stdout.
async function* lines(stream: ReadableStream<Uint8Array>): AsyncGenerator<Record<string, unknown>> {
  const decoder = new TextDecoder();
  let buffer = "";
  for await (const chunk of stream) {
    buffer += decoder.decode(chunk, { stream: true });
    let newline: number;
    while ((newline = buffer.indexOf("\n")) >= 0) {
      const line = buffer.slice(0, newline).trim();
      buffer = buffer.slice(newline + 1);
      if (!line) continue;
      try {
        yield JSON.parse(line);
      } catch {
        console.warn("dictation: bad helper line", line);
      }
    }
  }
}

async function runOnce(args: string[]): Promise<Record<string, unknown>[]> {
  const proc = Bun.spawn([HELPER, ...args], { stdout: "pipe", stderr: "inherit" });
  const out: Record<string, unknown>[] = [];
  for await (const line of lines(proc.stdout)) out.push(line);
  await proc.exited;
  return out;
}

// Speech model state for each language.
export async function speechModelStatus(
  languages: DictationLanguage[],
): Promise<Record<DictationLanguage, SpeechModelStatus>> {
  const out = await runOnce(["status", ...languages]);
  const statuses = out.find((l) => l.type === "statuses")?.statuses;
  if (!statuses) throw new Error(String(out.find((l) => l.type === "error")?.message ?? "No answer from the speech helper"));
  return statuses as Record<DictationLanguage, SpeechModelStatus>;
}

// Downloads a language's speech model. `onProgress` gets 0 to 1.
export async function downloadSpeechModel(
  language: DictationLanguage,
  onProgress: (fraction: number) => void,
): Promise<SpeechModelStatus> {
  const proc = Bun.spawn([HELPER, "download", language], { stdout: "pipe", stderr: "inherit" });
  let status: SpeechModelStatus | undefined;
  let error = "";
  for await (const line of lines(proc.stdout)) {
    if (line.type === "progress") onProgress(Number(line.fraction));
    if (line.type === "status") status = line.status as SpeechModelStatus;
    if (line.type === "error") error = String(line.message);
  }
  await proc.exited;
  if (!status) throw new Error(error || "The download failed");
  return status;
}

// The one live dictation. A new start stops the old one first.
let session: { proc: Bun.Subprocess<"pipe", "pipe", "inherit"> } | null = null;

// Starts listening. Events go to `onEvent` until a "done" or "error" event.
export function startDictation(
  language: DictationLanguage,
  words: string[],
  onEvent: (event: DictationEvent) => void,
) {
  stopDictation();
  const proc = Bun.spawn([HELPER, "listen", language, words.join("\n")], {
    stdin: "pipe",
    stdout: "pipe",
    stderr: "inherit",
  });
  const current = { proc };
  session = current;
  void (async () => {
    let ended = false;
    try {
      for await (const line of lines(proc.stdout)) {
        if (line.type === "done" || line.type === "error") ended = true;
        onEvent(line as DictationEvent);
      }
    } finally {
      const code = await proc.exited;
      if (!ended) onEvent(code === 0 ? { type: "done" } : { type: "error", message: `The speech helper stopped (exit ${code})` });
      if (session === current) session = null;
    }
  })();
}

// Asks the helper to stop listening. It sends the last text, then "done".
export function stopDictation() {
  if (!session) return;
  session.proc.stdin.write("stop\n");
  session.proc.stdin.end();
  session = null;
}
