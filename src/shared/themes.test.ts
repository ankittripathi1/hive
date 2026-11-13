import { expect, test } from "bun:test";
import { PALETTES, paletteFor } from "./themes";

function luminance(hex: string) {
  const channels = hex.slice(1).match(/../g)!.map((part) => {
    const channel = parseInt(part, 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return channels[0]! * 0.2126 + channels[1]! * 0.7152 + channels[2]! * 0.0722;
}

test("retired dark selections resolve to Beeswax Dark and saved selections still resolve", () => {
  for (const id of ["graphite", "night-hive", "slate", "midnight", "evergreen"])
    expect(paletteFor("dark", id).id).toBe("beeswax-dark");
  expect(paletteFor("dark", "mono-dark").id).toBe("mono-dark");
  expect(paletteFor("light", "beeswax").id).toBe("beeswax");
});

for (const palette of PALETTES.filter((palette) => palette.mode === "dark" || ["linear-light", "paper-light", "sage-light", "mist-light"].includes(palette.id))) {
  test(`${palette.name} keeps text readable on its surfaces`, () => {
    const pairs = [
      ["foreground", "background"],
      ["foreground", "popover"],
      ["foreground", "secondary"],
      ["muted-foreground", "background"],
      ["muted-foreground", "muted"],
      ["sidebar-foreground", "sidebar"],
      ["sidebar-foreground", "sidebar-accent"],
      ["primary-foreground", "primary"],
      ["added", "background"],
      ["removed", "background"],
      ["ask", "background"],
    ];
    for (const [text, surface] of pairs) {
      const values = [text, surface].map((key) => luminance(palette.colors[`--${key}`]!));
      const ratio = (Math.max(...values) + 0.05) / (Math.min(...values) + 0.05);
      expect(ratio, `${text} on ${surface}`).toBeGreaterThanOrEqual(4.5);
    }
  });
}
