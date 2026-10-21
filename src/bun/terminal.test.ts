import { expect, test } from "bun:test";
import { Terminals } from "./terminal";

test("interactive terminal has a TTY, resizes, accepts Ctrl+C and reports shell exit", async () => {
  let output = "";
  let exit: number | undefined;
  const terminals = new Terminals((event) => {
    if (event.kind === "data") output += event.data;
    else exit = event.code;
  });
  const until = async (predicate: () => boolean) => {
    const deadline = Date.now() + 5000;
    while (!predicate() && Date.now() < deadline) await Bun.sleep(10);
    expect(predicate()).toBe(true);
  };
  try {
    terminals.open("shell", process.cwd(), { cols: 80, rows: 24 });
    terminals.resize("shell", { cols: 91, rows: 31 });
    terminals.write("shell", "test -t 0 && printf '\\124\\124\\131_OK\\n'; pwd; stty size\r");
    await until(() => output.includes("TTY_OK\r\n") && output.includes(process.cwd()) && output.includes("31 91"));
    terminals.write("shell", "sleep 30\r");
    await Bun.sleep(100);
    terminals.write("shell", "\x03");
    terminals.write("shell", "printf '\\111\\116\\124ERRUPTED\\n'\r");
    await until(() => output.includes("INTERRUPTED\r\n"));
    terminals.write("shell", "exit 7\r");
    await until(() => exit === 7);
    expect(() => terminals.write("shell", "ls\r")).toThrow("Terminal has exited");
  } finally {
    terminals.closeAll();
  }
}, 10000);

test("invalid sizes, duplicate IDs and writes to closed shells are rejected", () => {
  const terminals = new Terminals(() => {});
  try {
    expect(() => terminals.open("bad", process.cwd(), { cols: NaN, rows: 24 })).toThrow("Invalid terminal dimensions");
    terminals.open("shell", process.cwd(), { cols: 80, rows: 24 });
    expect(() => terminals.open("shell", process.cwd(), { cols: 80, rows: 24 })).toThrow("duplicate");
    terminals.close("shell");
    terminals.close("shell");
    expect(() => terminals.write("shell", "echo nope\r")).toThrow("Terminal has exited");
  } finally {
    terminals.closeAll();
  }
});
