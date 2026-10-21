# Keep chat visible beside tasks and files

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat

Projects and their sessions share the left sidebar, with a folder row and a connecting rail. The right inspector contains Changes, Tasks and Files. Task details, diffs and file previews open there while the chat and composer stay mounted. Both sidebars can be resized and collapsed. In narrow windows the inspector stacks below the chat.

Session and project menus remain available, including archive visibility, terminal imports and new sessions. Git status follows the selected session's worktree; file previews remain scoped to each session. A task's Open file button previews its TASK.md in the inspector.

## Validation

- Browser checked using the actual App with a temporary mocked desktop RPC transport: task opening, diff opening, file previews, task source files, draft preservation, project switching, inspector collapse/reopen, and layouts at 1024 and 1440 pixels. Chat remained mounted and visible.
- TypeScript check and Vite production build pass.
- Full suite: 135 pass, 1 existing failure in src/bun/context.test.ts (slash-command compact expectation). Ollama tests pass when allowed to bind local test-server ports.
- Native Electrobun window was not exercised. Browser checks used fixture data and did not send messages to agents or modify project files through the app.
