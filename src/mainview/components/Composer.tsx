import { useLayoutEffect, useRef, useState } from "react";
import { ArrowUp, Square } from "lucide-react";
import { Button } from "@/components/ui/button";

type Props = {
  placeholder: string;
  busy: boolean; // the bee is working: show Stop, and sending steers it
  onSubmit: (text: string) => void;
  onStop: () => void;
  children?: React.ReactNode; // pickers shown in the footer, like the model
};

// The message box at the bottom of a chat. Enter sends, Shift+Enter adds a
// line. It grows with the text up to a limit. The footer holds the pickers
// on the left and Send (or Stop while the bee works) on the right.
export function Composer({ placeholder, busy, onSubmit, onStop, children }: Props) {
  const [text, setText] = useState("");
  const box = useRef<HTMLTextAreaElement>(null);

  // Fit the height to the text, between one line and about 12 lines.
  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 260)}px`;
  }, [text]);

  function send() {
    if (!text.trim()) return;
    onSubmit(text);
    setText("");
  }

  return (
    <div className="mx-auto w-full max-w-3xl px-4 pb-4">
      <div className="rounded-xl border bg-card shadow-lg shadow-black/20 focus-within:border-primary/40">
        <textarea
          ref={box}
          rows={1}
          value={text}
          placeholder={placeholder}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            // isComposing: don't send while an input method is still building a word.
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send();
            }
          }}
          className="block w-full resize-none bg-transparent px-4 pt-3 pb-1 text-sm outline-none placeholder:text-muted-foreground"
        />
        <div className="flex items-center gap-1 px-2 pb-2">
          <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1">{children}</div>
          {busy && (
            <Button size="icon-sm" variant="secondary" title="Stop the current turn" onClick={onStop}>
              <Square className="fill-current" />
            </Button>
          )}
          <Button size="icon-sm" title={busy ? "Send now to steer" : "Send"} disabled={!text.trim()} onClick={send}>
            <ArrowUp />
          </Button>
        </div>
      </div>
    </div>
  );
}
