import { listTerminalSessions, readTerminalSession } from "../src/bun/terminalSessions";

// Shows saved sessions and a short transcript preview using only disk reads.
async function main(): Promise<void> {
  for (const projectPath of [
    "/Users/ankittripathi/Developer/hive",
    "/Users/ankittripathi/Developer/experiments",
  ]) {
    const sessions = await listTerminalSessions(projectPath);
    console.log(`\n${projectPath}: ${sessions.length} sessions`);
    for (const session of sessions.slice(0, 5)) {
      console.log(session.sessionId, session.title, new Date(session.updatedAt).toISOString());
    }
    const newest = sessions[0];
    if (!newest) continue;
    console.log(`Blocks of ${newest.sessionId}:`);
    for (const block of await readTerminalSession(projectPath, newest.sessionId)) {
      const text = block.kind === "tool" ? `${block.name} ${JSON.stringify(block.input)}` : block.text;
      console.log(block.kind, text.slice(0, 80).replaceAll("\n", " "));
    }
  }
}

await main();
