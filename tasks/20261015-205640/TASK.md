# Evaluate assistant-ui components for Hive

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

Track selective adoption of assistant-ui components. Keep Hive’s current backend and theme. Use plain disclosures for activity rather than forcing the connected rail. Each item names the component and the part of Hive it would improve. On 2026-10-16 the user requested implementation one component at a time, in checklist order.

## Component checklist

- [x] Run activity — group commentary and tool runs in a collapsible disclosure with saved timing and a visible final answer; plain groups replace the original connected rail.
- [x] Tool call — compact per-tool disclosures with request/result details, running state and explicit errors inside the activity group.
- [x] Todo list — restyle the Tatr checklist from the supplied beUI reference: circular marks, completed rows, count at the right, and a stable compact header when collapsed. Keep edit controls secondary.
- [x] Agent plan — show provider-reported plan steps, current work and completed count in chat; preserve the latest successful plan outside collapsed activity details.
- [x] Code diff — shared compact file previews for Edit, MultiEdit and apply_patch, with filenames, addition/deletion counts and line backgrounds.
- [x] Reviewable diff — render proposed file changes inside pending edit approvals and wire allow/deny to the existing request-level edit protocol; per-hunk approval is not supported.
- [x] Terminal block — bounded command/output surface with working directory, running/completed/failed/approval states and copy-command feedback.
- [x] Interactive terminal — real login shell in a resizable bottom pane, with keyboard input, ANSI output, Ctrl+C and separate project/worktree shells. Added following the user's clarification that they also want a full terminal like coding harnesses.
- [x] Approval card — explicit waiting state, tool context, preview, existing permission scopes, disabled buttons while answering and retryable errors.
- [ ] Option list — present agent questions with concise selectable answers.
- [ ] Question flow — guide multi-step clarification and planning discussions.
- [ ] Subagent list — show Queen’s worker bees and their progress together.
- [ ] Agent status — distinguish working, waiting for input and finished bees.
- [ ] Composer — evaluate its attachment, toolbar and send/stop patterns for Hive’s message input.
- [ ] Context breakdown — explain what occupies the context window.
- [ ] Cost meter — show usage costs when Hive has reliable provider data.
- [ ] Inline citation — render compact citations within research responses.
- [ ] Sources — collect references into a consistent source display.

## Integration constraints

Prefer standalone components wired to existing Hive state. Preserve specialized terminal/diff detail views; the user no longer requires a connected activity rail. Do not replace the chat runtime merely to adopt presentation components. Implement and verify remaining items individually, explaining their placement and how to try them.

## Component references

- [Run activity](https://www.assistant-ui.com/elements/run-activity)
- [Tool call](https://www.assistant-ui.com/elements/tool-call)
- [Todo list](https://www.assistant-ui.com/elements/todo-list)
- [Agent plan](https://www.assistant-ui.com/elements/agent-plan)
- [Code diff](https://www.assistant-ui.com/elements/code-diff)
- [Reviewable diff](https://www.assistant-ui.com/elements/reviewable-diff)
- [Terminal block](https://www.assistant-ui.com/elements/terminal-block)
- [Approval card](https://www.assistant-ui.com/elements/approval-card)
- [Option list](https://www.assistant-ui.com/elements/option-list)
- [Question flow](https://www.assistant-ui.com/elements/question-flow)
- [Subagent list](https://www.assistant-ui.com/elements/subagent-list)
- [Agent status](https://www.assistant-ui.com/elements/agent-status)
- [Composer](https://www.assistant-ui.com/elements/composer)
- [Context breakdown](https://www.assistant-ui.com/elements/context-breakdown)
- [Cost meter](https://www.assistant-ui.com/elements/cost-meter)
- [Inline citation](https://www.assistant-ui.com/elements/inline-citation)
- [Sources](https://www.assistant-ui.com/elements/sources)

## Follow-up fixes

- [x] Keep the composer in place when To-dos collapse; remove the long collapsed step preview.
- [x] Make the transcript the only conversation scroller to prevent scrolling past the composer into empty space.
- [x] Simplify Run activity and Tool call to normal collapsible groups without connector rails.
- [x] Review beUI, HextaUI, LiveKit and the supplied Collect UI link; record the findings below.

## Updated component direction

- beUI Agent Todo List: use the supplied screenshot as the visual direction for our own editable Tatr checklist. Circular pending/completed marks and a restrained header fit Hive; do not invent in-progress or cancelled states that the task file does not contain. https://beui.dev/components/agents/todo-list
- beUI Approval Card, File Diff and Tool Result: evaluate these for clearer permissions, edit previews and tool summaries. These are the next useful visual references alongside assistant-ui. https://beui.dev/components/agents/approval-card
- beUI Card Folder: the supplied page demonstrates an animated payment card/purse with number and CVV controls. It is not a good fit for Hive’s project navigation or planning UI. Do not add it. https://beui.dev/components/blocks/card-folder
- HextaUI Agent Todos: useful ideas include an editable plan review, completed-step folding and per-step tool details. The block is Pro and requires an access token; no paid source was installed. Its live states require real agent plan events, beyond our current Markdown checkboxes. https://hextaui.com/blocks/agent-todos
- LiveKit Agents UI: AgentControlBar, AgentChatIndicator and audio visualizers are candidates for a future live voice conversation feature. They sit on LiveKit’s real-time session platform, so do not add its SDK merely to restyle text chat or dictation. https://docs.livekit.io/reference/components/agents-ui/
- Collect UI: the supplied URL currently resolves to a network-directory/sponsor page rather than a todo-design gallery. No component source or implementation recommendation could be verified there. https://collectui.com/designs/todo-list-ui-design-inspiration

Continue implementation in checklist order; Option list is next. Discuss plan approval/editing, per-hunk approval and live voice as separate features.

## How to see the components

### Agent plan

- Open a Claude Code, Codex or OpenCode session in any project. Ask: “Use your plan/todo tool to create a three-step plan for this change, then work through it and update each step as you go.” Supply a real change you want the agent to perform.
- The **Agent plan** card appears in that response's chat activity area once the provider publishes a structured plan. Collapse the “Model working/worked” disclosure: the latest plan stays visible, with completed count, progress bar and explicit step statuses.
- Claude Code and OpenCode use their existing `TodoWrite` tool events. Codex's `turn/plan/updated` notifications are now saved as plan tool snapshots through Hive's existing transcript path. Saved plans remain available when reopening the conversation; updates show within the response that contains them.
- Plain Markdown plans do not produce this card. The card reports provider progress; it does not imply user approval or invent progress when a turn ends. Hive's editable discussion To-dos stay independent.
- Frontend changes load through the existing Vite HMR instance. The Codex event handler requires the updated Bun backend on the next development restart/rebuild; an already-running backend will not receive this new handler through frontend HMR.
- Verification: focused parser, Codex notification and disclosure-rendering tests pass; TypeScript and Vite production build pass. Full-suite failures remain in the unrelated context slash-command test and Ollama test-server socket setup. Desktop/browser visual inspection was unavailable because Computer Use access to Hive-dev and Brave Browser was denied.

### Code diff

- Ask a bee to edit a file. Expand its activity group, then the Edited tool row. Edit, MultiEdit and Codex apply_patch calls show a filename, additions/deletions and colored changed lines. Failed calls also show their error; these previews are tool inputs, not proof an edit succeeded.
- The Changes sidebar keeps its existing full unified/split, syntax-highlighted viewer. Write calls keep their raw content view because an overwrite input does not provide the old file needed for an honest diff.

### Reviewable diff and Approval card

- Set a session's access to **Ask me** and ask the bee to edit a file. When the provider asks for edit permission, its proposed changes appear in the approval card above the composer. Choose **Allow these edits once** or **Deny**; **Always allow in this session** appears only when the provider permits that scope.
- The decision covers the entire tool request. Hive's permission protocol has no per-hunk acceptance; no pretend Keep/Discard controls were added. Unknown edit formats retain their raw input so details remain inspectable.
- Buttons disable while the decision is sent. A failed RPC leaves the card in place with an error and enabled retry controls.

### Terminal block

- Ask a bee to run a command such as `git status --short`. Expand the shell tool row in chat to see its terminal surface, command, working directory (when supplied), output and run status. **Copy** copies the command, with copy errors shown inline.
- With **Ask me** access, shell permission requests use the same surface in **Awaiting approval** state before execution. Safe commands may be auto-approved by the provider, so a prompt is not guaranteed for every command.

### Interactive terminal

- Restart the development app with `hutch run dev:hmr` after this backend change; frontend HMR cannot install the new PTY RPC handlers. The running instance was left intact during implementation.
- Open a project and click the **Terminal** icon at the right of the session tabs, or press **Cmd+`** (Mac) / **Ctrl+`**. Drag the divider above the bottom pane to resize it.
- Try `pwd`, `git status`, or an interactive command such as `top`. Type normally; **Ctrl+C** interrupts the foreground command. The shell starts in the selected session's worktree when one exists, otherwise in the project folder. The header shows the starting folder; shell `cd` changes are local to that shell.
- The toggle and **Hide terminal** button keep the shell and running commands alive. Switching between project/worktree folders restores each folder's existing shell. **Close terminal shell** stops it; **Start new shell** opens a fresh one after close or exit. Closing the project/window ends its shells. App restart does not restore terminal processes or scrollback.
- This is a user-controlled shell, independent of the agent's permission approvals and read-only tool-output blocks.
- Verification: real PTY integration tests cover terminal input, working directory, dimensions, Ctrl+C, shell exit and rejected invalid/closed sessions. TypeScript and production build pass; changed UI modules return HTTP 200 from the existing Vite instance. The full suite reports 127 passing tests and the same six unrelated context/Ollama failures. Desktop visual verification remains unavailable in this session.
