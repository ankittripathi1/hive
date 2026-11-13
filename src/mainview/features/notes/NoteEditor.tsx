import { useEffect, useRef } from "react";
import { defaultKeymap, history, historyKeymap } from "@codemirror/commands";
import { markdown } from "@codemirror/lang-markdown";
import { HighlightStyle, indentUnit, syntaxHighlighting } from "@codemirror/language";
import { Compartment, EditorState } from "@codemirror/state";
import { EditorView, drawSelection, keymap } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { Vim } from "@replit/codemirror-vim";
import { tabKeys, vimWithExtras } from "./vimExtras";

type Props = {
  initial: string; // the text when the editor opens. After that the editor owns it.
  vimMode: boolean;
  onChange: (text: string) => void;
  onSave: () => void; // Cmd+S, or :w in vim
};

// Which editor :w saves. Vim's ex commands are global, so each editor
// registers its save here.
const saves = new WeakMap<EditorView, () => void>();
Vim.defineEx("write", "w", (cm: { cm6: EditorView }) => saves.get(cm.cm6)?.());

// The markdown editor for one note, with an optional vim mode. Mount it again
// (with a new key) to open another note.
export function NoteEditor({ initial, vimMode, onChange, onSave }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const vimSlot = useRef(new Compartment());
  // The latest callbacks, so the editor made once on mount never calls stale ones.
  const latest = useRef({ onChange, onSave });
  latest.current = { onChange, onSave };

  useEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: initial,
        extensions: [
          // vim must come first so its keys win over the default ones.
          vimSlot.current.of(vimMode ? vimWithExtras() : []),
          // vim hides the browser's selection, so the editor draws its own.
          drawSelection(),
          history(),
          keymap.of([
            { key: "Mod-s", preventDefault: true, run: () => (latest.current.onSave(), true) },
            ...tabKeys,
            ...defaultKeymap,
            ...historyKeymap,
          ]),
          // 4 spaces nest both "- " and "1. " list items in markdown.
          indentUnit.of("    "),
          EditorState.tabSize.of(4),
          markdown(),
          syntaxHighlighting(markdownStyle),
          EditorView.lineWrapping,
          theme,
          EditorView.updateListener.of((u) => {
            if (u.docChanged) latest.current.onChange(u.state.doc.toString());
          }),
        ],
      }),
    });
    saves.set(editor, () => latest.current.onSave());
    view.current = editor;
    editor.focus();
    return () => editor.destroy();
    // The editor is made once. `initial` only seeds it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Turns vim on or off without losing the text or the cursor.
  useEffect(() => {
    const editor = view.current;
    if (!editor) return;
    editor.dispatch({ effects: vimSlot.current.reconfigure(vimMode ? vimWithExtras() : []) });
    editor.focus();
  }, [vimMode]);

  return <div ref={host} className="min-h-0 flex-1 overflow-hidden" />;
}

// Headings bold, emphasis italic, code dimmed. No colors, so it fits every theme.
const markdownStyle = HighlightStyle.define([
  { tag: tags.heading, fontWeight: "600" },
  { tag: tags.strong, fontWeight: "600" },
  { tag: tags.emphasis, fontStyle: "italic" },
  { tag: tags.link, textDecoration: "underline" },
  { tag: [tags.monospace, tags.processingInstruction, tags.meta], color: "var(--muted-foreground)" },
]);

// Makes CodeMirror look like the rest of Hive and follow its light and dark themes.
const theme = EditorView.theme({
  "&": { height: "100%", backgroundColor: "transparent", color: "var(--foreground)", fontSize: "var(--code-font-size, 12px)" },
  "&.cm-focused": { outline: "none" },
  ".cm-scroller": { fontFamily: "var(--font-mono)", lineHeight: "1.6" },
  ".cm-content": { padding: "40px 32px", caretColor: "var(--foreground)" },
  ".cm-cursor": { borderLeftColor: "var(--foreground)" },
  ".cm-fat-cursor": { backgroundColor: "var(--foreground) !important", color: "var(--background) !important" },
  "&:not(.cm-focused) .cm-fat-cursor": { backgroundColor: "transparent !important", outline: "1px solid var(--foreground)" },
  ".cm-selectionBackground, &.cm-focused .cm-selectionBackground": {
    backgroundColor: "color-mix(in oklab, var(--primary) 30%, transparent) !important",
  },
  ".cm-panels": { backgroundColor: "var(--background)", color: "var(--foreground)" },
  ".cm-panels-bottom": { borderTop: "1px solid var(--border)" },
  ".cm-vim-panel": { padding: "2px 32px", fontFamily: "var(--font-mono)" },
  ".cm-vim-panel input": { color: "var(--foreground)", fontFamily: "var(--font-mono)" },
});
