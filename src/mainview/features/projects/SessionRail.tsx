import { useLayoutEffect, useRef, useState, type ReactNode } from "react";

// One continuous rail points to the selected session; hover/focus previews another.
export function SessionRail({ children, hidden }: { children: ReactNode; hidden: boolean }) {
  const root = useRef<HTMLDivElement>(null);
  const [activeY, setActiveY] = useState<number | null>(null);
  const [previewY, setPreviewY] = useState<number | null>(null);

  function center(row: Element) {
    const box = row.getBoundingClientRect();
    return box.top - root.current!.getBoundingClientRect().top + box.height / 2;
  }

  useLayoutEffect(() => {
    const list = root.current!;
    function measure() {
      const selected = list.querySelector('[aria-current="page"]');
      const row = selected?.closest('.hive-session-hook');
      setActiveY(row && row.getBoundingClientRect().height ? center(row) : null);
      setPreviewY(null);
    }
    measure();
    const resize = new ResizeObserver(measure);
    resize.observe(list);
    const mutation = new MutationObserver(measure);
    mutation.observe(list, { subtree: true, attributes: true, attributeFilter: ['aria-current'] });
    return () => { resize.disconnect(); mutation.disconnect(); };
  }, [children, hidden]);

  function preview(target: EventTarget | null) {
    const row = target instanceof Element ? target.closest('.hive-session-hook') : null;
    setPreviewY(row ? center(row) : null);
  }

  return (
    <div ref={root} hidden={hidden} className="hive-session-tree relative mt-1.5 ml-3 pl-3 pb-1"
      onPointerOver={(event) => preview(event.target)} onPointerLeave={() => setPreviewY(null)}
      onFocusCapture={(event) => preview(event.target)} onBlurCapture={() => setPreviewY(null)}>
      {activeY !== null && <span aria-hidden="true" className="hive-session-rail text-primary/70" style={{ height: activeY }} />}
      {previewY !== null && previewY !== activeY && <span aria-hidden="true" className="hive-session-rail text-muted-foreground/30" style={{ height: previewY }} />}
      {children}
    </div>
  );
}
