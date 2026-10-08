# Hive

## Problem Statement

How might I get one desktop app where I talk to a Queen agent that knows all my projects, starts worker bees on them with the model I pick, and lets me watch, steer and measure every bee, without tmux and without paying for API keys on top of my subscriptions?

## Recommended Direction

Hive is the app. The **Queen** is the first agent I talk to. It's one long chat that always stays open. I can discuss an idea with it, and when I say "let's start", it creates the project and starts **worker bees** to build it. While the bees work, I keep talking to the Queen about other things, like making notes.

Every bee is a session inside Hive, with its own tab. I can open any bee's tab and type to it directly when it goes wrong. No tmux: sessions run inside Hive's own Bun process.

Hive uses my own subscriptions. It runs Claude Code (and later Codex) with my existing login, through the official tools. It never asks for an API key and never touches my login token.

Notes, docs, research and memory come later as features in the same app.

## Three ways to work

1. **Through the Queen.** "Queen, fix the login bug in firstmate." The Queen starts a bee in that project and watches it.
2. **Straight into a project.** I pick a project in Hive and open a session there myself. It's like running `claude` in that folder, but with Hive's tabs, stats and model picker. The Queen is not involved.
3. **Terminal sessions.** Sessions I start with `claude` in a terminal show up under their project. I can open one in Hive and continue it. A Hive session can also be continued in a terminal with `claude --resume <id>`. Don't use one session in both places at the same time.

All three are the same thing inside Hive: a bee record. A bee knows who started it (me, the Queen, or the terminal).

## How it works

**Bees are records, sessions are replaceable.** Hive owns each bee's record: project, provider, model, transcript, stats, and the provider's session id. The live session behind a bee can end or crash. The next message starts it again with `resume`, so nothing is lost.

**Engines.** Each provider is an engine with one small interface: list models, start a session, send, change model, interrupt, close.
- **Claude Code** runs through the Claude Agent SDK. The SDK runs my installed `claude`, so it uses my login. The SDK gives typed messages, the live model list, model switching inside a session, interrupt, and `canUseTool` for permission prompts.
- **Codex** comes later, through `codex app-server`.

**Models are never hardcoded.** Hive asks each engine for the models my account can use. When a new model ships, it shows up in Hive.

**The Queen's tools.** The Queen gets Hive tools written in TypeScript (through the SDK's in-process tool server): list projects, create a project, start a bee, message a bee, read a bee's recent messages, stop a bee. These call the same code the UI uses, so a bee the Queen starts is the same as a bee I start.

**Reports.** When a bee finishes or gets stuck, Hive sends the Queen a short report. The Queen tells me and waits. It does not give the bee its next step on its own.

**Model and provider switching.** The model can change between turns, inside the same session. Switching provider (Claude to Codex) is a handoff: Hive writes a short brief of the session and starts the other provider with it.

## Worktrees and merging

New projects don't need worktrees. The bee works directly in the new folder.

For an existing project, each bee gets its own git worktree and branch (like `hive/fix-stats`), so it never touches my main folder.

1. The bee works on its branch, runs the tests, and commits.
2. It reports what it did and which files changed.
3. I review: Hive shows the diff in the bee's tab, one key opens the worktree in my editor, and later a "Run" button starts the project from the worktree.
4. I say "merge it". The bee merges into main, runs the tests again, deletes its worktree and branch, and the session ends. The transcript stays in Hive.
5. If it's not right, I keep chatting in the bee's tab.

Safety rules: if my main folder has uncommitted changes, the bee waits and tells me. If there's a merge conflict, the bee fixes it on its branch first, then asks again.

## Folders and settings

Hive's home is `~/.hive/`:

```
~/.hive/
  config.json      settings
  hive.db          bees, transcripts, stats (SQLite)
  CLAUDE.md        the Queen's role and rules
  memory/          what the Queen remembers about me
  worktrees/       bee worktrees, per project
  notes/           default notes folder
  docs/            default docs folder
```

These folders are settings:

| Setting | Default | Used for |
|---|---|---|
| Projects folder | `~/Developer` | what the Queen sees, where new projects go |
| Notes folder | `~/.hive/notes` | notes the Queen or bees write |
| Docs folder | `~/.hive/docs` | longer documents |

Where each agent runs:
- **The Queen** runs in `~/.hive`. It can read the projects folder but not change it. Bees make the changes.
- **A bee** runs in its project folder, or its worktree.

The Queen asks once before it creates a new project folder ("create `~/Developer/dsa-notes`?"), then goes ahead.

## Notes and docs

Notes and docs are plain Markdown files in the notes and docs folders, not rows in the database. I can open them in any editor. Agents read and write them with their normal file tools. For a small note, the Queen writes it itself. For a bigger job, it starts a bee. A note and doc view inside Hive comes after the MVP, in the spirit of Odysseus's documents and notes.

## Stack

- Electrobun for the window, with the main process on **Bun** (not Cottontail: Cottontail 0.7.1's `events` module breaks the Agent SDK).
- Helper agents (Codex, OpenCode) built some parts in their own worktrees; each was reviewed before it was merged.
- React, Tailwind 4 and shadcn components for the UI.
- Claude Agent SDK for Claude Code. `codex app-server` for Codex later.
- `bun:sqlite` for state.

## Key Assumptions to Validate

- [ ] **Subscription sessions are enough for real work.** Track the 5-hour and 7-day limit use per bee from day one.
- [ ] **WebKit stays smooth with many bees streaming.** Run 5 bees at once and check the UI.
- [ ] **The Queen picks the right project from plain words.** Try 10 real requests and count the wrong picks.
- [ ] **Reviewing a bee's work in Hive beats opening the folder myself.** If I keep going to the terminal to check, the diff and run features need work.

## What's built

All of the MVP below works and is committed, one feature per commit.

- **Projects and sessions.** Projects I add (Codex style), session cards per project, a Queen entry on top, archive and delete.
- **`~/.hive` and SQLite.** Settings in `config.json`, bees in `hive.db`, so a restart loses nothing. Terminal sessions show up under their project and can be continued in Hive.
- **Permission prompts.** Allow once, always allow in this session, or deny. Rules never get written into the repo.
- **The Queen.** Its home in `~/.hive`, its tools (`list_projects`, `create_project`, `start_bee`, `list_bees`, `read_bee`, `message_bee`, `stop_bee`, `merge_bee`), free reads in every project, and bee reports.
- **Worktrees and merging.** Bees can work on their own branch, and Merge brings it in safely.
- **Codex.** A second engine through `codex app-server`, and switching a session between Claude and Codex with a handoff brief.
- **The UI.** Nav rail, session cards, chat with pickers in the composer, Markdown and tool cards, a code pane with changes and files, Notes and Docs, Settings.

## Next

- Run the Queen when the window is closed (a background Hive).
- A real terminal pane in the app, like monocode's.
- "Ask Hive" over notes, docs, Linear and email.
- Effort and other model settings in the composer.
- Tests for `applyEvent`, `handoffBrief` and the git merge checks.

## Not Doing (and Why)

- **Notes, docs, research, memory views, "ask Hive"**: after the control room works. The MVP only writes notes as files.
- **Email and compare**: I won't use them.
- **Own text editor**: a diff view plus "open in editor" covers it.
- **tmux**: sessions live inside Hive.
- **API keys and my own model loop**: Hive uses my subscriptions through the official tools.
- **Auto-merge or auto-push**: bees merge only when I say so, and never push.
- **Windows, Linux, cloud, multi-user**: Mac only, for me only.

## Open Questions

- Should the Queen keep working when the window is closed? That needs Hive to run in the background.
- Should a bee's finished branch also become a PR, or stay local?
- How short should bee reports to the Queen be, so they don't eat the plan's limits?
