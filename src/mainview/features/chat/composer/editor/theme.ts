import { EditorView } from "@codemirror/view";

// The prompt editor's look. It matches the old textarea: small text, the
// composer's padding, no focus outline, and a height cap with scrolling.
// Layout-specific sizes, like the welcome screen's taller box, live in
// index.css under `.hive-prompt-editor`.
export const promptTheme = EditorView.theme({
    "&": {
        fontFamily: "var(--font-chat, var(--font-sans))",
        fontSize: "var(--chat-font-size, 14px)",
        lineHeight: "1.6",
        backgroundColor: "transparent",
    },
    "&.cm-focused": {
        outline: "none",
    },
    ".cm-scroller": {
        fontFamily: "inherit",
        lineHeight: "inherit",
        maxHeight: "260px",
        overflowY: "auto",
    },
    ".cm-content": {
        padding: "0.875rem 1rem 0.5rem",
        minHeight: "2.625rem",
        caretColor: "var(--foreground)",
    },
    ".cm-line": {
        padding: "0",
    },
    ".cm-placeholder": {
        color: "var(--muted-foreground)",
    },
});
