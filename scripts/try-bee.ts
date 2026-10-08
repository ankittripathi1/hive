import { startClaudeBee } from "../src/bun/engines/claude-cli";
const bee = startClaudeBee({
  cwd: process.argv[2] ?? process.cwd,
  model: "haiku",
  onEvent(e) {
    if (e.type === "text") console.log(e.text);
    else if (e.type === "tool_call") console.log(`>${e.name}`, JSON.stringify(e.input).slice(0, 120))
    else if (e.type === "tool_result") return;
    else console.log(e);

    if (e.type === "turn_done") bee.stop()
  }
})

bee.send("read package.json and tell me what this project is.")
