import { expect, test } from "bun:test";
import { typographyStyle } from "./typography";

test("older settings keep their UI size and receive independent typography defaults", () => {
  const style = typographyStyle({ uiFont: "serif", uiSize: 110 });
  expect(style.fontSize).toBe("17.6px");
  expect(style.variables["--font-chat"]).toBe(style.fontFamily);
  expect(style.variables["--chat-font-size"]).toBe("14px");
  expect(style.variables["--code-font-size"]).toBe("12px");
  expect(style.variables["--terminal-font-size"]).toBe("13px");
});

test("changing each text surface leaves the other font choices independent", () => {
  const style = typographyStyle({ uiFont: "inter", uiSize: 16, chatFont: "manrope", chatSize: 18, codeFont: "fira-code", codeSize: 15, terminalFont: "jetbrains-mono", terminalSize: 20 });
  expect(style.fontFamily).toContain("Inter");
  expect(style.variables["--font-chat"]).toContain("Manrope");
  expect(style.variables["--font-mono"]).toContain("Fira Code");
  expect(style.variables["--font-terminal"]).toContain("JetBrains Mono");
  expect(style.variables["--chat-font-size"]).toBe("18px");
  expect(style.variables["--code-font-size"]).toBe("15px");
  expect(style.variables["--terminal-font-size"]).toBe("20px");
});

test("invalid per-surface sizes use their own readable defaults", () => {
  const style = typographyStyle({ chatSize: NaN, codeSize: 0, terminalSize: Infinity });
  expect(style.variables["--chat-font-size"]).toBe("14px");
  expect(style.variables["--code-font-size"]).toBe("12px");
  expect(style.variables["--terminal-font-size"]).toBe("13px");
});
