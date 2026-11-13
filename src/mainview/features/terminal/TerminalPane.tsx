import { useEffect, useRef, useState } from "react";
import { Terminal } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import { RotateCcw, SquareTerminal, Trash2, X } from "lucide-react";
import { onTerminalEvent, rpc } from "@/rpc";
import { Button } from "@/shared/ui/button";
import { createTerminalResizer } from "./terminalResize";
import "@xterm/xterm/css/xterm.css";

export function TerminalPane({ cwd, active, resizing = false, onHide }: { cwd: string; active: boolean; resizing?: boolean; onHide: () => void }) {
  const host = useRef<HTMLDivElement>(null);
  const terminal = useRef<Terminal>();
  const [generation, setGeneration] = useState(0);
  const [status, setStatus] = useState("Starting shell…");
  const [running, setRunning] = useState(false);
  const close = useRef<() => void>(() => {});
  const canFit = useRef(false);
  canFit.current = active && !resizing;
  const fitVisible = useRef<() => void>(() => {});
  const focusOnReveal = useRef(false);

  useEffect(() => {
    const element = host.current!;
    const id = crypto.randomUUID();
    const term = new Terminal({ cursorBlink: true, fontSize: 13, scrollback: 5000, allowProposedApi: false, disableStdin: true });
    terminal.current = term;
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(element);
    let disposed = false;
    let ready = false;
    let stopped = false;
    let requestFontFit = () => {};
    setStatus("Starting shell…");
    setRunning(false);
    const error = (reason: unknown) => {
      if (!disposed) setStatus(reason instanceof Error ? reason.message : String(reason));
    };
    const theme = () => {
      const css = getComputedStyle(element);
      const foreground = css.getPropertyValue("--foreground").trim();
      term.options.theme = {
        background: css.getPropertyValue("--background").trim(), foreground,
        cursor: foreground, selectionBackground: css.getPropertyValue("--muted").trim(),
      };
      const fontFamily = css.getPropertyValue("--font-terminal").trim() || css.getPropertyValue("--font-mono").trim() || "monospace";
      const fontSize = Number.parseFloat(css.getPropertyValue("--terminal-font-size")) || 13;
      if (term.options.fontFamily !== fontFamily || term.options.fontSize !== fontSize) {
        term.options.fontFamily = fontFamily;
        term.options.fontSize = fontSize;
        requestFontFit();
      }
    };
    theme();
    const themes = new MutationObserver(theme);
    themes.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    if (canFit.current && element.clientWidth >= 80 && element.clientHeight >= 40) fit.fit();
    const initialSize = { cols: term.cols, rows: term.rows };
    const resizer = createTerminalResizer(
      () => ready && canFit.current && element.clientWidth >= 80 && element.clientHeight >= 40,
      () => { fit.fit(); return { cols: term.cols, rows: term.rows }; },
      ({ cols, rows }) => { if (ready && !stopped) void rpc.request.terminalResize({ id, cols, rows }).catch(error); },
      initialSize,
    );
    fitVisible.current = resizer.now;
    requestFontFit = resizer.request;
    document.fonts.addEventListener("loadingdone", requestFontFit);
    const observer = new ResizeObserver(resizer.request);
    observer.observe(element);
    resizer.now();
    const unsubscribe = onTerminalEvent((event) => {
      if (event.id !== id) return;
      if (event.kind === "data") term.write(event.data);
      else {
        stopped = true;
        setRunning(false);
        term.options.disableStdin = true;
        setStatus(`Shell exited (${event.code})`);
      }
    });
    const input = term.onData((data) => {
      if (ready && !stopped) void rpc.request.terminalWrite({ id, data }).catch(error);
    });
    close.current = () => {
      stopped = true;
      term.options.disableStdin = true;
      setRunning(false);
      setStatus("Terminal closed");
      void rpc.request.terminalClose({ id }).catch(error);
    };
    void rpc.request.terminalOpen({ id, cwd, ...initialSize }).then(() => {
      ready = true;
      if (disposed) { void rpc.request.terminalClose({ id }).catch(() => {}); return; }
      if (!stopped) {
        term.options.disableStdin = false;
        setRunning(true);
        setStatus("");
        resizer.now();
        if (canFit.current) term.focus();
      }
    }).catch(error);
    return () => {
      disposed = true;
      themes.disconnect();
      document.fonts.removeEventListener("loadingdone", requestFontFit);
      observer.disconnect();
      resizer.dispose();
      fitVisible.current = () => {};
      unsubscribe();
      input.dispose();
      term.dispose();
      terminal.current = undefined;
      if (ready) void rpc.request.terminalClose({ id }).catch(() => {});
    };
  }, [cwd, generation]);

  useEffect(() => { focusOnReveal.current = active; }, [active]);
  useEffect(() => {
    if (active && !resizing) {
      const frame = requestAnimationFrame(() => {
        fitVisible.current();
        if (focusOnReveal.current) {
          focusOnReveal.current = false;
          terminal.current?.focus();
        }
      });
      return () => cancelAnimationFrame(frame);
    }
  }, [active, resizing]);

  return <section aria-label="Interactive terminal" className="flex h-full min-h-0 flex-col bg-background text-foreground">
    <div className="flex h-9 shrink-0 items-center gap-2 hive-section-header px-3 text-xs">
      <SquareTerminal size={14} />
      <span className="font-medium">Terminal</span>
      <span title={cwd} className="min-w-0 flex-1 truncate text-muted-foreground">{cwd}</span>
      <span role="status" className="max-w-[40%] truncate text-muted-foreground" title={status}>{status}</span>
      {!running && <Button type="button" variant="quiet" size="icon-xs" aria-label="Start new shell" title="Start new shell" onClick={() => setGeneration((n) => n + 1)}><RotateCcw size={14} /></Button>}
      {running && <Button type="button" variant="quiet" size="icon-xs" aria-label="Close terminal shell" title="Close shell and its running command" onClick={() => close.current()}><Trash2 size={14} /></Button>}
      <Button type="button" variant="quiet" size="icon-xs" aria-label="Hide terminal" title="Hide terminal (keeps shell running)" onClick={onHide}><X size={14} /></Button>
    </div>
    <div ref={host} className="min-h-0 flex-1 overflow-hidden p-2" />
  </section>;
}
