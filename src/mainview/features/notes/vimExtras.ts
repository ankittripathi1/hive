import { indentLess, indentMore } from "@codemirror/commands";
import { indentUnit } from "@codemirror/language";
import { Prec, type Extension } from "@codemirror/state";
import { EditorView, type KeyBinding } from "@codemirror/view";
import { Vim, getCM, vim } from "@replit/codemirror-vim";
import { changeSurround, deleteSurround, wrap, type Change } from "./surround";

// The vim plugin's editor handle. Only the parts used here.
type VimCM = {
  cm6: EditorView;
  state: {
    vim?: {
      insertMode: boolean;
      visualMode: boolean;
      inputState: { keyBuffer: string[]; operator?: string | null; registerName?: string | null; prefixRepeat: string[] };
    };
  };
  indexFromPos(pos: { line: number; ch: number }): number;
};

// What the surround layer waits for next, per editor.
type Pending =
  | { step: "after-operator"; key: "d" | "c" | "y" } // d, c or y was pressed: is "s" next?
  | { step: "ds" } // waits for the character to delete
  | { step: "cs" } // waits for the character to replace
  | { step: "cs-to"; from: string } // waits for the new character
  | { step: "ys" } // waits for a motion, or "s" for the whole line
  | { step: "wrap"; from: number; to: number }; // waits for the character to wrap with

const pending = new WeakMap<EditorView, Pending>();

// A key vim never gets from the keyboard. Pressing ys sends it, so vim reads
// the motion that follows and then calls the surround operator below.
const YS_OPERATOR = "<HiveSurround>";

Vim.defineOperator("hiveSurround", (cm, _args, ranges) => {
  const c = cm as unknown as VimCM;
  const range = ranges[0];
  const a = c.indexFromPos(range.anchor);
  const h = c.indexFromPos(range.head);
  pending.set(c.cm6, { step: "wrap", from: Math.min(a, h), to: Math.max(a, h) });
  return a < h ? range.anchor : range.head;
});
Vim.mapCommand(YS_OPERATOR, "operator", "hiveSurround", {}, {});

// Vim with the extras Zed has built in: surround (ys, cs, ds, visual S),
// a mode label at the bottom, and yanks copied to the system clipboard.
export function vimWithExtras(): Extension {
  copyYanksToClipboard();
  return [Prec.highest(EditorView.domEventHandlers({ keydown: surroundKey })), vim({ status: true })];
}

// Runs before vim sees a key. Takes the keys that belong to surround and
// passes everything else on. Returns true when it used the key.
function surroundKey(event: KeyboardEvent, view: EditorView): boolean {
  const cm = getCM(view) as unknown as VimCM | null;
  const state = cm?.state.vim;
  if (!cm || !state || state.insertMode) return false;
  if (["Shift", "Alt", "Control", "Meta", "CapsLock"].includes(event.key)) return false;
  const key = event.metaKey || event.ctrlKey || event.altKey ? null : event.key;
  const step = pending.get(view);

  const take = () => {
    event.preventDefault();
    return true;
  };

  if (!step) {
    const input = state.inputState;
    const clean = input.keyBuffer.length === 0 && !input.operator && !input.registerName && input.prefixRepeat.length === 0;
    if (!clean) return false;
    if (state.visualMode && key === "S") {
      // Visual S: wrap the selection. Leaving visual mode keeps the range.
      const { from, to } = view.state.selection.main;
      Vim.exitVisualMode(cm as never, false);
      pending.set(view, { step: "wrap", from, to });
      return take();
    }
    if (!state.visualMode && (key === "d" || key === "c" || key === "y")) {
      pending.set(view, { step: "after-operator", key });
      return take();
    }
    return false;
  }

  pending.delete(view);
  if (step.step === "after-operator") {
    if (key === "s") {
      pending.set(view, { step: step.key === "d" ? "ds" : step.key === "c" ? "cs" : "ys" });
      return take();
    }
    // Not surround: give vim the held key, then let it handle this one too.
    Vim.handleKey(cm as never, step.key, "user");
    return false;
  }
  if (step.step === "ys" && key !== "s") {
    // A motion like iw or $. Vim reads it, then calls hiveSurround.
    Vim.handleKey(cm as never, YS_OPERATOR, "user");
    return false;
  }

  // Every step below waits for one plain character. Escape or any other key cancels.
  if (!key || key.length !== 1) return take();
  const text = view.state.doc.toString();
  const pos = view.state.selection.main.head;

  if (step.step === "ys") {
    // yss: the whole line, without its indent.
    const line = view.state.doc.lineAt(pos);
    const indent = line.text.length - line.text.trimStart().length;
    pending.set(view, { step: "wrap", from: line.from + indent, to: line.to });
  } else if (step.step === "ds") {
    apply(view, deleteSurround(text, pos, key));
  } else if (step.step === "cs") {
    pending.set(view, { step: "cs-to", from: key });
  } else if (step.step === "cs-to") {
    apply(view, changeSurround(text, pos, step.from, key));
  } else if (step.step === "wrap") {
    apply(view, wrap(step.from, step.to, key));
  }
  return take();
}

// Makes the changes as one undo step and puts the cursor where the pair starts.
function apply(view: EditorView, changes: Change[] | null) {
  if (!changes) return;
  view.dispatch({ changes, selection: { anchor: changes[0].from } });
}

// Copies every yank (y, yy, yiw...) to the system clipboard, like Zed does.
// Deletes don't, so dd doesn't overwrite what you copied. Runs once.
let clipboardHooked = false;
function copyYanksToClipboard() {
  if (clipboardHooked) return;
  clipboardHooked = true;
  const registers = Vim.getRegisterController();
  const pushText = registers.pushText.bind(registers);
  registers.pushText = (name, operator, text, linewise, blockwise) => {
    pushText(name, operator, text, linewise, blockwise);
    if (operator === "yank" && (!name || name === '"' || name === "+" || name === "*")) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  };
}

// Tab and Shift+Tab for notes. On a list item, or with text selected, Tab
// indents the line. Anywhere else it adds spaces. In vim's normal and visual
// modes it does nothing, so it never moves focus out of the editor.
export const tabKeys: KeyBinding[] = [
  {
    key: "Tab",
    run: (view) => {
      const state = (getCM(view) as unknown as VimCM | null)?.state.vim;
      if (state && !state.insertMode) return true;
      const line = view.state.doc.lineAt(view.state.selection.main.head);
      const selected = view.state.selection.ranges.some((r) => !r.empty);
      if (selected || /^\s*([-*+]|\d+[.)])\s/.test(line.text)) return indentMore(view);
      view.dispatch(view.state.replaceSelection(view.state.facet(indentUnit)));
      return true;
    },
  },
  { key: "Shift-Tab", run: (view) => (indentLess(view), true) },
];
