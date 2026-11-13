import { homedir } from "node:os";
import { join } from "node:path";

// An app opened from Finder gets a short PATH without ~/.local/bin or
// /opt/homebrew/bin, so codex, claude, gh and node aren't found. This asks the
// user's login shell for its PATH once at startup and puts it on process.env.
// Bun.which and Bun.spawn keep the PATH Hive started with, so use `which`
// below and pass `env: process.env` when spawning tools.
function loginShellPath(): string | undefined {
  const shell = process.env.SHELL || "/bin/zsh";
  const mark = "__HIVE_PATH__";
  try {
    const out = Bun.spawnSync([shell, "-ilc", `printf '${mark}%s${mark}' "$PATH"`], {
      stdin: "ignore",
      stderr: "ignore",
      timeout: 5000,
    });
    // Shell startup files may print their own text, so read between the marks.
    return out.stdout.toString().split(mark)[1] || undefined;
  } catch {
    return undefined;
  }
}

const fallback = [join(homedir(), ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin"];
const parts = [...(loginShellPath() ?? "").split(":"), ...(process.env.PATH ?? "").split(":"), ...fallback];
process.env.PATH = [...new Set(parts.filter(Boolean))].join(":");

// Finds a command on the login shell PATH, or on `path` when given.
export function which(name: string, path = process.env.PATH): string | null {
  return Bun.which(name, { PATH: path });
}
