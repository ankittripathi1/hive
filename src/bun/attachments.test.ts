import { expect, test } from "bun:test";
import { isImageUpload, withFilePaths } from "./attachments";

test("only the image types the engines take count as images", () => {
  expect(isImageUpload({ name: "a.png", mediaType: "image/png", data: "" })).toBe(true);
  expect(isImageUpload({ name: "a.pdf", mediaType: "application/pdf", data: "" })).toBe(false);
  expect(isImageUpload({ name: "a.svg", mediaType: "image/svg+xml", data: "" })).toBe(false);
});

test("file paths are listed after the message", () => {
  expect(withFilePaths("Sum this up", [])).toBe("Sum this up");
  expect(withFilePaths("Sum this up", ["/a/report.pdf", "/b/data.csv"])).toBe(
    "Sum this up\n\nAttached files:\n- /a/report.pdf\n- /b/data.csv",
  );
  expect(withFilePaths("  ", ["/a/report.pdf"])).toBe("Attached files:\n- /a/report.pdf");
});
