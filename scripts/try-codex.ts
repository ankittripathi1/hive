import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { codexEngine } from "../src/bun/engines/codex";
import type { EngineEvent, Runtime } from "../src/bun/engines/types";

// Runs a short live check using the user's login and a disposable workspace.
async function main() {
  const models = await codexEngine.listModels();
  console.log("models", models.map((m) => m.id).join(", "));
  const model = models.find((m) => /mini|spark|luna/i.test(m.id)) ?? models[0];
  if (!model) throw new Error("Codex returned no models");
  console.log("selected", model.id);
  const cwd = await mkdtemp(join(tmpdir(), "hive-codex-"));
  const events: EngineEvent[] = [];
  let permissions = 0;
  let sessionId: string | undefined;
  let runtime: Runtime | undefined;
  let interruptTimer: ReturnType<typeof setTimeout> | undefined;
  let interruptLongTurn = false;
  let waiter: { predicate: (event: EngineEvent) => boolean; resolve: (event: EngineEvent) => void; reject: (err: Error) => void } | undefined;

  // Waits for the next expected event and fails if the server stops or hangs.
  function waitFor(predicate: (event: EngineEvent) => boolean): Promise<EngineEvent> {
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        waiter = undefined;
        reject(new Error("Timed out waiting for Codex"));
      }, 60_000);
      waiter = {
        predicate,
        resolve(event) { clearTimeout(timer); waiter = undefined; resolve(event); },
        reject(err) { clearTimeout(timer); waiter = undefined; reject(err); },
      };
    });
  }

  // Registers the completion wait before sending so fast turns cannot be missed.
  async function send(text: string) {
    const from = events.length;
    const done = waitFor((event) => event.type === "turn_done");
    runtime!.send(text);
    await done;
    return events.slice(from);
  }

  // Prints events and wakes the current check, including after a thread resumes.
  function onEvent(event: EngineEvent) {
    events.push(event);
    console.log(JSON.stringify(event));
    if (event.type === "started") sessionId = event.sessionId;
    if (interruptLongTurn && event.type === "tool_call" && event.name === "shell") {
      interruptLongTurn = false;
      interruptTimer = setTimeout(() => {
        console.log("interrupt requested");
        runtime!.interrupt();
      }, 500);
    }
    if (waiter?.predicate(event)) waiter.resolve(event);
    else if (event.type === "exited") waiter?.reject(new Error(`Codex exited: ${event.code}`));
  }

  try {
    const started = waitFor((event) => event.type === "started");
    runtime = codexEngine.start({
      cwd, model: model.id,
      // Prints the approval and grants this one call only.
      async askPermission(request, signal) {
        if (signal.aborted) return "deny";
        permissions++;
        console.log("approval allow", JSON.stringify(request));
        return "allow";
      },
      onEvent,
    });
    await started;
    await send("Say hi in two words.");
    const memory = await send("What did I just ask you? One line.");
    if (!memory.some((event) => event.type === "text" && /two words/i.test(event.text))) {
      throw new Error("Memory check did not recall the two-word request");
    }
    console.log("PASS memory");
    const command = await send("Run `mkdir approval-probe` in this workspace using your shell tool, then say done. Do not use any other tools.");
    if (!permissions || !command.some((event) => event.type === "tool_result" && !event.isError)) {
      throw new Error("Command approval check failed");
    }
    console.log("PASS command approval");
    interruptLongTurn = true;
    await send("Run `sleep 20` in the foreground with your shell tool and wait for it to finish. Do not use any other tools.");
    if (interruptLongTurn) throw new Error("Long turn never started its command");
    console.log("PASS interrupt");
    await send("Say still here in two words.");
    console.log("PASS session alive after interrupt");
    const exited = waitFor((event) => event.type === "exited");
    runtime.close();
    await exited;
    const resumed = waitFor((event) => event.type === "started");
    runtime = codexEngine.start({
      cwd, model: model.id, resumeId: sessionId, onEvent,
      // No command is needed for the resumed memory check.
      async askPermission() { return "deny"; },
    });
    // Send before initialization finishes to check the startup queue on resume.
    runtime.send("What was my very first request? One line.");
    await resumed;
    const resumeDone = await waitFor((event) => event.type === "turn_done");
    if (!events.slice(events.findLastIndex((event) => event.type === "started")).some((event) => event.type === "text" && /two words/i.test(event.text))) {
      throw new Error("Resumed thread did not remember the first request");
    }
    console.log("PASS resume", JSON.stringify(resumeDone));
  } finally {
    if (interruptTimer) clearTimeout(interruptTimer);
    runtime?.close();
    await rm(cwd, { recursive: true, force: true });
  }
}

await main();
