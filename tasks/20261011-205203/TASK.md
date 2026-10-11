# Codex sessions follow the skill list

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

A new Codex bee gets only the On skills, the same as Claude. Hive passes a `skills.config` entry for every known skill in the thread's config overrides: enabled for On, disabled for Manual and Off. Hive sets every skill, so its list wins over `~/.codex/config.toml`. Hive never writes to the Codex config file. Don't use the app-server's skill config write call, because it changes the global file.

First check that the per-thread override takes a `skills.config` list with `name` selectors. If it doesn't, use one path selector for each skill.

## Acceptance criteria

- [ ] A new Codex thread's `skills/list` reports only the On skills as enabled.
- [ ] A skill that `~/.codex/config.toml` turns off, but Hive has On, is enabled in Hive's Codex threads.
- [ ] `~/.codex/config.toml` doesn't change.
- [ ] The `codex` CLI outside Hive keeps its own skill settings.
- [ ] A test covers the session plan to Codex `skills.config` entries.

## Blocked by

- 20261011-205158 (Claude sessions get only the On skills)
