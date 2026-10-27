import { StateEffect, StateField, type Extension } from "@codemirror/state";
import { Decoration, EditorView, type DecorationSet } from "@codemirror/view";

// A styled range of the prompt text, like a task title or unsure dictated words.
export type TextMark = { from: number; to: number; className: string };

// Replaces all marks at once. The composer sends the full list on each render.
export const setMarks = StateEffect.define<TextMark[]>();

// Holds the marks as decorations. Typing moves them along with the text until
// the composer sends a fresh list.
const marksField = StateField.define<DecorationSet>({
    create: () => Decoration.none,
    update(marks, tr) {
        let next = marks.map(tr.changes);
        for (const effect of tr.effects) {
            if (effect.is(setMarks))
                next = toDecorations(effect.value, tr.state.doc.length);
        }
        return next;
    },
    provide: (field) => EditorView.decorations.from(field),
});

// Turns marks into sorted decorations, dropping empty or out-of-range ones.
function toDecorations(marks: TextMark[], length: number): DecorationSet {
    const ranges = marks
        .filter((m) => m.from < m.to && m.to <= length)
        .sort((a, b) => a.from - b.from)
        .map((m) =>
            Decoration.mark({ class: m.className }).range(m.from, m.to),
        );

    return Decoration.set(ranges);
}

export const marksExtension: Extension = marksField;
