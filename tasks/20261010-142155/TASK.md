# Ui redesign the sidebar to make the working tab clearly visible to user

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat

The selected session has a distinct tab surface, stronger label, and an outlined
sidebar row. The project sidebar can collapse to an icon rail. Session rows,
source-control rows, and conversation sections have more breathing room.

Files and diffs share a resizable preview alongside the conversation. On narrow
windows the preview stacks below the chat and the project sidebar collapses.

Verified with TypeScript, focused file-preview tests, and compilation through the
running Vite server. Native visual verification was unavailable in this session.

The session tab bar spans the chat and its file pane. File headers sit below that
bar, aligned with the chat header. Each session keeps its own preview when
switching tabs; closing a session removes its preview.
