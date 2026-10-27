import { mkdirSync } from "node:fs";
import { basename, join, resolve, sep } from "node:path";
import type { ImageRef, ImageUpload } from "../shared/bee";
import { HIVE_DIR } from "./home";

// Files attached to messages are saved here once, so the transcript only
// keeps a path and the database stays small.
const ATTACHMENTS_DIR = join(HIVE_DIR, "attachments");

// The image types every engine accepts, with their file extension.
const EXTENSIONS: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
};

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_FILE_BYTES = 25 * 1024 * 1024;

// True for the image types the engines take as images. Other uploads are plain files.
export function isImageUpload(upload: ImageUpload): boolean {
  return upload.mediaType in EXTENSIONS;
}

// Saves any other file the user attached, like a PDF, and returns its path.
// It keeps the original name inside its own folder, so the bee sees "report.pdf".
// Refuses files over 25 MB.
export async function saveFile(upload: ImageUpload): Promise<string> {
  const bytes = Buffer.from(upload.data, "base64");
  if (bytes.length > MAX_FILE_BYTES) throw new Error(`${upload.name} is over 25 MB.`);
  const name = basename(upload.name).replace(/^\.+/, "") || "file";
  const path = join(ATTACHMENTS_DIR, crypto.randomUUID(), name);
  await Bun.write(path, bytes);
  return path;
}

// Adds the saved file paths to the end of the message, so the bee can open them with its own tools.
export function withFilePaths(text: string, paths: string[]): string {
  if (paths.length === 0) return text;
  const list = ["Attached files:", ...paths.map((path) => `- ${path}`)].join("\n");
  return text.trim() ? `${text}\n\n${list}` : list;
}

// Saves an image the user pasted or picked, and returns where it lives.
// Refuses other file types and images over 10 MB.
export async function saveImage(upload: ImageUpload): Promise<ImageRef> {
  const ext = EXTENSIONS[upload.mediaType];
  if (!ext) throw new Error(`${upload.name}: only PNG, JPEG, GIF and WebP images can be attached.`);
  const bytes = Buffer.from(upload.data, "base64");
  if (bytes.length > MAX_BYTES) throw new Error(`${upload.name} is over 10 MB.`);

  mkdirSync(ATTACHMENTS_DIR, { recursive: true });
  const path = join(ATTACHMENTS_DIR, `${crypto.randomUUID()}.${ext}`);
  await Bun.write(path, bytes);
  return { path, mediaType: upload.mediaType, name: upload.name };
}

// Reads a saved image as base64. Only files inside the attachments folder,
// so the UI can't use this to read other files.
export async function readImageBase64(path: string): Promise<string> {
  const file = resolve(path);
  if (!file.startsWith(resolve(ATTACHMENTS_DIR) + sep)) throw new Error("Not a Hive attachment.");
  return Buffer.from(await Bun.file(file).arrayBuffer()).toString("base64");
}

// Reads a saved image as a data URL the UI can show in an <img>.
export async function readImageDataUrl(path: string): Promise<string> {
  const ext = path.split(".").pop() ?? "";
  const mediaType = Object.keys(EXTENSIONS).find((type) => EXTENSIONS[type] === ext) ?? "image/png";
  return `data:${mediaType};base64,${await readImageBase64(path)}`;
}
