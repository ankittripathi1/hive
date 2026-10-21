import type { TerminalEvent, TerminalSize } from "../shared/terminal";
import { which } from "./shellPath";

function size({ cols, rows }: TerminalSize) {
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 1 || cols > 1000 || rows > 1000) {
    throw new Error("Invalid terminal dimensions");
  }
}

// Shells belong to the window; hiding the pane leaves them running.
export class Terminals {
  private sessions = new Map<string, Bun.Subprocess>();

  constructor(private send: (event: TerminalEvent) => void) {}

  open(id: string, cwd: string, dimensions: TerminalSize) {
    size(dimensions);
    if (!id || id.length > 100 || this.sessions.has(id)) throw new Error("Invalid or duplicate terminal ID");
    if (this.sessions.size >= 32) throw new Error("Close an existing terminal first");
    const shell = which(process.env.SHELL || "/bin/zsh");
    if (!shell) throw new Error("Login shell was not found");
    const decoder = new TextDecoder();
    let endStream!: () => void;
    const streamEnded = new Promise<void>((resolve) => { endStream = resolve; });
    let pending = "";
    let timer: ReturnType<typeof setTimeout> | undefined;
    const flush = () => {
      clearTimeout(timer);
      timer = undefined;
      if (pending) this.send({ id, kind: "data", data: pending });
      pending = "";
    };
    const proc = Bun.spawn([shell, "-il"], {
      cwd,
      env: { ...process.env, TERM: "xterm-256color", COLORTERM: "truecolor", TERM_PROGRAM: "Hive" },
      terminal: {
        ...dimensions,
        data: (_, bytes) => {
          pending += decoder.decode(bytes, { stream: true });
          if (pending.length >= 65536) flush();
          else timer ??= setTimeout(flush, 16);
        },
        exit: () => { pending += decoder.decode(); flush(); endStream(); },
      },
    });
    this.sessions.set(id, proc);
    void proc.exited.then(async (code) => {
      // Process exit and PTY EOF are separate events; drain the final output.
      await streamEnded;
      proc.terminal?.close();
      if (this.sessions.get(id) === proc) this.sessions.delete(id);
      this.send({ id, kind: "exit", code });
    });
  }

  write(id: string, data: string) {
    if (typeof data !== "string" || data.length > 1048576) throw new Error("Terminal input is too large");
    this.get(id).terminal?.write(data);
  }

  resize(id: string, dimensions: TerminalSize) {
    size(dimensions);
    this.get(id).terminal?.resize(dimensions.cols, dimensions.rows);
  }

  close(id: string) {
    const proc = this.sessions.get(id);
    if (!proc) return;
    this.sessions.delete(id);
    // Closing the PTY hangs up its foreground job as well as the shell.
    proc.terminal?.close();
    if (proc.exitCode === null) proc.kill("SIGHUP");
  }

  closeAll() {
    for (const id of this.sessions.keys()) this.close(id);
  }

  private get(id: string) {
    const proc = this.sessions.get(id);
    if (!proc || proc.exitCode !== null) throw new Error("Terminal has exited");
    return proc;
  }
}
