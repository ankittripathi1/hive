import { useEffect, useMemo, useState } from "react";
import { ChevronRight, File, Folder, FolderOpen } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  files: string[];
  selected?: string | null;
  onSelect: (path: string) => void;
};

type Node = { name: string; path: string; children?: Map<string, Node> };

// The folders above a path, like "a/b/c.ts" -> ["a", "a/b"], to open them.
function parentPaths(path?: string | null) {
  const parts = path?.split("/") ?? [];
  return parts.slice(0, -1).map((_, index) => parts.slice(0, index + 1).join("/"));
}

// Shows a compact file tree. Pass listFiles output and a callback to open a file.
export function FileTree({ files, selected, onSelect }: Props) {
  const tree = useMemo(() => {
    const root = new Map<string, Node>();
    for (const path of files) {
      const parts = path.split("/");
      let children = root;
      parts.forEach((name, index) => {
        let node = children.get(name);
        if (!node) {
          node = { name, path: parts.slice(0, index + 1).join("/") };
          children.set(name, node);
        }
        if (index < parts.length - 1) {
          node.children ??= new Map();
          children = node.children;
        }
      });
    }
    function sort(children: Map<string, Node>): Node[] {
      return [...children.values()].sort((a, b) =>
        Number(!!b.children) - Number(!!a.children) || a.name.localeCompare(b.name),
      );
    }
    const sorted = new Map<string, Node[]>();
    function collect(children: Map<string, Node>, path: string) {
      sorted.set(path, sort(children));
      for (const node of children.values()) {
        if (node.children) collect(node.children, node.path);
      }
    }
    collect(root, "");
    return sorted;
  }, [files]);
  const [open, setOpen] = useState(() => new Set(parentPaths(selected)));
  useEffect(() => {
    setOpen((current) => new Set([...current, ...parentPaths(selected)]));
  }, [selected]);

  function toggle(path: string) {
    setOpen((current) => {
      const next = new Set(current);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  }

  function rows(path: string, depth: number) {
    return tree.get(path)?.map((node) => {
      const folder = !!node.children;
      const expanded = open.has(node.path);
      const Icon = folder ? expanded ? FolderOpen : Folder : File;
      return (
        <li key={node.path}>
          <button
            type="button"
            className={cn(
              "flex w-full items-center gap-1 rounded-sm py-0.5 pr-2 text-left text-sm hover:bg-muted focus-visible:outline focus-visible:outline-ring",
              selected === node.path && "bg-muted",
            )}
            style={{ paddingLeft: depth * 12 + 4 }}
            aria-expanded={folder ? expanded : undefined}
            aria-current={!folder && selected === node.path ? "true" : undefined}
            title={node.path}
            onClick={() => folder ? toggle(node.path) : onSelect(node.path)}
          >
            <ChevronRight aria-hidden="true" className={cn("size-3 shrink-0 text-muted-foreground", !folder && "invisible", expanded && "rotate-90")} />
            <Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
            <span className="min-w-0 truncate">{node.name}</span>
          </button>
          {folder && expanded && <ul>{rows(node.path, depth + 1)}</ul>}
        </li>
      );
    });
  }

  return <nav aria-label="Project files" className="min-h-0 min-w-0 overflow-auto"><ul>{rows("", 0)}</ul></nav>;
}
