import {
  Atom,
  Braces,
  Code,
  File,
  FileCode,
  FileImage,
  FileTerminal,
  FileText,
  FlaskConical,
  Lock,
  Palette,
  Settings2,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";

type Look = { icon: LucideIcon; color: string };

// The icon and color for each file extension.
const BY_EXTENSION: Record<string, Look> = {};
function add(extensions: string, look: Look) {
  for (const ext of extensions.split(" ")) BY_EXTENSION[ext] = look;
}
add("tsx jsx", { icon: Atom, color: "text-sky-500" });
add("ts mts cts", { icon: FileCode, color: "text-blue-600 dark:text-blue-400" });
add("js mjs cjs", { icon: FileCode, color: "text-yellow-600 dark:text-yellow-400" });
add("json jsonc", { icon: Braces, color: "text-amber-600 dark:text-amber-400" });
add("md mdx txt", { icon: FileText, color: "text-indigo-500 dark:text-indigo-400" });
add("css scss less", { icon: Palette, color: "text-pink-500" });
add("html svelte vue", { icon: Code, color: "text-orange-600 dark:text-orange-400" });
add("py", { icon: FileCode, color: "text-teal-600 dark:text-teal-400" });
add("go", { icon: FileCode, color: "text-cyan-600 dark:text-cyan-400" });
add("rs swift", { icon: FileCode, color: "text-orange-600 dark:text-orange-400" });
add("png jpg jpeg gif svg webp ico", { icon: FileImage, color: "text-purple-500" });
add("yml yaml toml ini env", { icon: Settings2, color: "text-rose-500" });
add("sh zsh bash fish", { icon: FileTerminal, color: "text-green-600 dark:text-green-400" });
add("lock lockb", { icon: Lock, color: "text-muted-foreground" });

const TEST: Look = { icon: FlaskConical, color: "text-emerald-600 dark:text-emerald-400" };
const OTHER: Look = { icon: File, color: "text-muted-foreground" };

// A small colored icon for a file, picked from its name. Test files get a flask.
export function FileIcon({ path, className }: { path: string; className?: string }) {
  const name = path.slice(path.lastIndexOf("/") + 1).toLowerCase();
  const ext = name.includes(".") ? name.slice(name.lastIndexOf(".") + 1) : "";
  const look = /\.(test|spec)\.[a-z]+$/.test(name) ? TEST : BY_EXTENSION[ext] ?? OTHER;
  const Icon = look.icon;
  return <Icon aria-hidden className={cn("size-3.5 shrink-0", look.color, className)} />;
}
