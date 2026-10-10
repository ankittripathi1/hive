import { join } from "node:path";
import { HIVE_DIR } from "./home";
import { appendFileSync, existsSync, mkdirSync, readdirSync, renameSync, rmSync, statSync } from "node:fs";

export const LOG_DIR = join(HIVE_DIR, "logs")
export const LOG_PATH = join(LOG_DIR, "hive.log")

const MAX_BYTES = 5 * 1024 * 1024;
const KEEP_OLD = 5;

mkdirSync(LOG_DIR, { recursive: true })
rotate()

function rotate() {
  if (!existsSync(LOG_PATH) || statSync(LOG_PATH).size <= MAX_BYTES) return;
  const stamp = new Date().toISOString().slice(0, 19).replace("T", "_").replaceAll(":", "-");
  renameSync(LOG_PATH, join(LOG_DIR, `hive-${stamp}.log`));
  const old = readdirSync(LOG_DIR).filter((f) => /^hive-.+\.log$/.test(f)).sort();
  for (const file of old.slice(0, -KEEP_OLD)) rmSync(join(LOG_DIR, file));
}

function write(level: string, args: unknown[]) {
  const time = new Date().toISOString().replace("T", " ").slice(0, 19);
  const text = args.map((a) => (typeof a === "string" ? a : Bun.inspect(a))).join(" ")
  try {
    appendFileSync(LOG_PATH, `${time}-[${level}]: ${text}\n`)
  } catch {

  }
}

for (const [method, level] of [["log", "INFO"], ["warn", "WARN"], ["error", "ERROR"]] as const) {
  const original = console[method].bind(console);
  console[method] = (...args: unknown[]) => {
    original(...args)
    write(level, args);
  }
}

process.on("uncaughtException", (err) => {
  write("FATAL", [err]);
  process.exit(1);
});
process.on("unhandledRejection", (reason) => {
  write("ERROR", ["unhandled rejection:", reason])
})

write("INFO", ["Hive started"])
