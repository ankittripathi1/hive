import { forwardRef, useImperativeHandle, useLayoutEffect, useRef } from "react";
import { defaultKeymap, history, historyKeymap, insertNewline } from "@codemirror/commands";
import { Annotation, Compartment, EditorSelection, EditorState, Prec } from "@codemirror/state";
import { EditorView, keymap, placeholder as placeholderText } from "@codemirror/view";
import { marksExtension, setMarks, type TextMark } from "./marks";
import { promptTheme } from "./theme";

// What the composer can do with the editor from outside.
export type PromptEditorHandle = {
  focus: () => void;
  blur: () => void;
  hasFocus: () => boolean;
  selection: () => { from: number; to: number };
  setCaret: (at: number) => void;
  // Whether the caret is on the first (up) or last (down) line shown on
  // screen, counting wrapped lines. Prompt history only acts there.
  caretOnEdge: (direction: "up" | "down") => boolean;
};

type Props = {
  value: string;
  placeholder: string;
  marks: TextMark[]; // styled ranges, like task titles and unsure dictated words
  attributes: Record<string, string>; // aria attributes for the editable element
  onChange: (value: string, caret: number) => void; // user edits only, not `value` updates
  onSelectionChange: (caret: number) => void;
  onFocusChange: (focused: boolean) => void;
  onKeyDown: (event: KeyboardEvent) => boolean; // runs before the editor's keys; true means handled
  onPaste: (event: ClipboardEvent) => void; // call preventDefault to stop the normal paste
};

// Tags changes that come from the `value` prop, so they aren't reported back as user edits.
const fromProp = Annotation.define<boolean>();

// Drops whose data is only text land in the editor. Files and tasks are left
// for the composer, which handles drops on the whole box.
const TEXT_DROP_TYPES = ["text/plain", "text/html", "text/uri-list"];

// The composer's text box, built on CodeMirror. The text is always the exact
// string that gets sent. Enter is left to `onKeyDown`, Shift+Enter adds a line,
// and the box grows with the text up to a limit, then scrolls.
export const PromptEditor = forwardRef<PromptEditorHandle, Props>(function PromptEditor(props, ref) {
  const host = useRef<HTMLDivElement>(null);
  const view = useRef<EditorView | null>(null);
  const latest = useRef(props); // handlers read the newest props without rebuilding the editor
  latest.current = props;
  const placeholderSlot = useRef(new Compartment());
  const attributesSlot = useRef(new Compartment());

  useLayoutEffect(() => {
    const editor = new EditorView({
      parent: host.current!,
      state: EditorState.create({
        doc: latest.current.value,
        extensions: [
          Prec.highest(keymap.of([{ any: (_view, event) => latest.current.onKeyDown(event) }])),
          keymap.of([{ key: "Shift-Enter", run: insertNewline }, ...historyKeymap, ...defaultKeymap]),
          history(),
          EditorView.lineWrapping,
          marksExtension,
          promptTheme,
          placeholderSlot.current.of(placeholderText(latest.current.placeholder)),
          attributesSlot.current.of(EditorView.contentAttributes.of(latest.current.attributes)),
          EditorView.domEventHandlers({
            paste: (event) => {
              latest.current.onPaste(event);
              return event.defaultPrevented;
            },
            drop: (event) => [...(event.dataTransfer?.types ?? [])].some((t) => !TEXT_DROP_TYPES.includes(t)),
          }),
          EditorView.updateListener.of((update) => {
            const { onChange, onSelectionChange, onFocusChange } = latest.current;
            const caret = update.state.selection.main.head;
            const userEdit = update.docChanged && !update.transactions.some((tr) => tr.annotation(fromProp));
            if (userEdit) onChange(update.state.doc.toString(), caret);
            if (update.selectionSet || update.docChanged) onSelectionChange(caret);
            if (update.focusChanged) onFocusChange(update.view.hasFocus);
          }),
        ],
      }),
    });
    view.current = editor;
    return () => {
      editor.destroy();
      view.current = null;
    };
  }, []);

  // Puts a new `value` into the editor when it differs, like after a send,
  // a picked command or a recalled prompt. The caret stays where it was.
  useLayoutEffect(() => {
    const editor = view.current;
    if (!editor) return;
    const current = editor.state.doc.toString();
    if (current === props.value) return;
    editor.dispatch({
      changes: { from: 0, to: current.length, insert: props.value },
      selection: EditorSelection.cursor(Math.min(editor.state.selection.main.head, props.value.length)),
      annotations: fromProp.of(true),
    });
  }, [props.value]);

  const marksKey = JSON.stringify(props.marks);
  useLayoutEffect(() => {
    view.current?.dispatch({ effects: setMarks.of(props.marks) });
  }, [marksKey]);

  useLayoutEffect(() => {
    view.current?.dispatch({
      effects: placeholderSlot.current.reconfigure(placeholderText(props.placeholder)),
    });
  }, [props.placeholder]);

  const attributesKey = JSON.stringify(props.attributes);
  useLayoutEffect(() => {
    view.current?.dispatch({
      effects: attributesSlot.current.reconfigure(EditorView.contentAttributes.of(props.attributes)),
    });
  }, [attributesKey]);

  useImperativeHandle(ref, () => ({
    focus: () => view.current?.focus(),
    blur: () => view.current?.contentDOM.blur(),
    hasFocus: () => !!view.current?.hasFocus,
    selection: () => {
      const range = view.current?.state.selection.main;
      return range ? { from: range.from, to: range.to } : { from: 0, to: 0 };
    },
    setCaret: (at) => {
      const editor = view.current;
      if (!editor) return;
      const pos = Math.min(at, editor.state.doc.length);
      editor.dispatch({ selection: EditorSelection.cursor(pos), scrollIntoView: true });
    },
    caretOnEdge: (direction) => {
      const editor = view.current;
      if (!editor) return true;
      const caret = editor.coordsAtPos(editor.state.selection.main.head);
      const edge = editor.coordsAtPos(direction === "up" ? 0 : editor.state.doc.length);
      if (!caret || !edge) return true;
      return direction === "up"
        ? Math.abs(caret.top - edge.top) < 2
        : Math.abs(caret.bottom - edge.bottom) < 2;
    },
  }), []);

  return <div ref={host} className="hive-prompt-editor" />;
});
