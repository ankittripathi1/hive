import { cn } from "@/lib/utils";
import { Folder } from "lucide-react";

// Tile colors. A project always gets the same one, picked from its path.
const COLORS = [
  "bg-sky-500/15 text-sky-700 dark:text-sky-300",
  "bg-emerald-500/15 text-emerald-700 dark:text-emerald-300",
  "bg-violet-500/15 text-violet-700 dark:text-violet-300",
  "bg-rose-500/15 text-rose-700 dark:text-rose-300",
  "bg-amber-500/15 text-amber-700 dark:text-amber-300",
  "bg-teal-500/15 text-teal-700 dark:text-teal-300",
  "bg-indigo-500/15 text-indigo-700 dark:text-indigo-300",
  "bg-orange-500/15 text-orange-700 dark:text-orange-300",
];

function colorFor(path: string) {
  let hash = 0;
  for (const char of path) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return COLORS[Math.abs(hash) % COLORS.length];
}

// A colored folder tile; the stable path color distinguishes project shortcuts.
export function ProjectBadge({ name, path, className }: { name: string; path: string; className?: string }) {
  return (
    <span
      aria-hidden
      title={name}
      className={cn("grid size-5 shrink-0 place-items-center rounded text-[0.6875rem] font-semibold uppercase", colorFor(path), className)}
    >
      <Folder className="size-[70%]" strokeWidth={1.8} />
    </span>
  );
}
