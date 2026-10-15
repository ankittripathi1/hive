import { useEffect, useRef, useState } from "react";
import { Excalidraw, restoreElements, serializeAsJSON } from "@excalidraw/excalidraw";
import type { ExcalidrawImperativeAPI } from "@excalidraw/excalidraw/types";
import "@excalidraw/excalidraw/index.css";
import { rpc } from "@/rpc";

// Edits a .excalidraw file in the preview pane. Changes are saved back to the
// same file a moment after you stop drawing, so agents can read it as JSON.
// When the file changes on disk (an agent edited it), the canvas updates.
export default function DrawingEditor({ cwd, path, content }: { cwd: string; path: string; content: string }) {
  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const [error, setError] = useState("");
  const [initial] = useState(() => parse(content));
  const saved = useRef(content);
  const pending = useRef<{ timer: ReturnType<typeof setTimeout>; save: () => void } | null>(null);

  // Show edits made outside Hive, unless our own save is still on its way.
  useEffect(() => {
    if (!api || pending.current || content === saved.current) return;
    const scene = parse(content);
    if (!scene) return;
    saved.current = content;
    api.updateScene({ elements: restoreElements(scene.elements ?? [], null) });
    if (scene.files) api.addFiles(Object.values(scene.files));
  }, [api, content]);

  // Save right away when the pane closes with a change still waiting.
  useEffect(() => () => {
    if (!pending.current) return;
    clearTimeout(pending.current.timer);
    pending.current.save();
  }, []);

  if (initial === undefined) return <p role="alert" className="p-4 text-sm text-destructive">This file is not a valid Excalidraw drawing.</p>;
  return (
    <div className="relative min-h-0 flex-1">
      {error && <p role="alert" className="absolute inset-x-0 bottom-0 z-10 bg-destructive/10 px-4 py-2 text-xs text-destructive">Couldn't save: {error}</p>}
      <div className="absolute inset-0">
        <Excalidraw
          excalidrawAPI={setApi}
          initialData={initial ?? undefined}
          theme={document.documentElement.classList.contains("dark") ? "dark" : "light"}
          UIOptions={{ canvasActions: { loadScene: false, saveToActiveFile: false } }}
          onChange={(elements, appState, files) => {
            if (pending.current) clearTimeout(pending.current.timer);
            const save = () => {
              pending.current = null;
              const json = serializeAsJSON(elements, appState, files, "local");
              if (json === saved.current) return;
              saved.current = json;
              rpc.request.writeProjectDrawing({ cwd, path, content: json }).then(
                () => setError(""),
                (e) => setError(e instanceof Error ? e.message : String(e)),
              );
            };
            pending.current = { timer: setTimeout(save, 600), save };
          }}
        />
      </div>
    </div>
  );
}

// An empty file is a new, blank drawing (null). Bad JSON is undefined.
function parse(text: string) {
  if (!text.trim()) return null;
  try {
    return JSON.parse(text) as { elements?: []; appState?: object; files?: Record<string, never> };
  } catch {
    return undefined;
  }
}
