# Hive

## Problem Statement

How might we give me one desktop app where I talk to a queen agent? It should know all my projects in `~/Developer`, start bees on my own agent loop with the model I pick, and let me watch, steer and measure every bee.

## Recommended Direction

A control room first. One main session with the queen. When the queen starts a bee, the bee shows up as a card in that session. Clicking it opens the bee's live transcript, diff and stats.

Every bee runs on Hive's own TypeScript agent loop, so I control the prompts, tools, models and rules. Hive does not reuse Odysseus or firstmate. They are only ideas to borrow from. Notes, docs, research and memory come later as more features in the same app.

Stack: Bun + TypeScript, Electrobun for the window, `bun:sqlite` for state, and two model adapters. One is Anthropic. The other is OpenAI-compatible, which covers DeepSeek, OpenRouter and local models.

## Key Assumptions to Validate

- [ ] **My loop is good enough for real work.** From week 2, do one real task a day in Hive and write down each failure.
- [ ] **Parallel bees are affordable on API keys.** Show cost per bee from day one, and add a daily budget cap.
- [ ] **WebKit stays smooth with many bees streaming.** In the first days, stream 5 fake bees at full speed and check the UI.
- [ ] **The queen picks the right project from plain words.** Try 10 real requests and count the wrong picks.

## MVP Scope

**In**

- Queen: lists and reads projects (read-only), starts, messages and stops bees, picks a model per bee.
- Bees: own loop with read, edit, write, grep and shell tools. Each bee gets its own git worktree.
- Steering: live transcript, send a message, pause, stop, change the model.
- Stats per bee and in total: input/output tokens, cache reads and writes, cache hit %, cost, time.
- Code pane: file tree, read-only view, the bee's diff, and an "open in my editor" key.
- State lives in SQLite, so a restart loses nothing.

**Out**: everything in the list below.

## Not Doing (and Why)

- **Notes, docs, research, memory, "ask Hive"**: these come after the control room works.
- **Email and compare**: I won't use them.
- **Own text editor**: a viewer plus "open in editor" covers the need.
- **tmux, Claude Code or Codex engines**: the point is my own loop.
- **Auto-merge or auto-push**: bees stop at a branch, and I merge.
- **Windows, Linux, cloud, multi-user**: Mac only, for me only.

## Open Questions

- When a bee finishes, what happens: a local branch only, or a PR too?
- Should the queen keep working when the window is closed? That needs a background process.
- Which providers and models go in the picker on day one?
- Should the queen start bees on its own, or always ask first?
