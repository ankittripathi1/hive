# New skill marks and first-start migration

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

A skill the user installs later shows a "new" mark on the Skills page. It starts in its default state. Opening the Skills page clears every "new" mark. Hive saves the seen names in a `seenSkills` list in its config.

First start after this change: when `seenSkills` is missing, Hive fills it with every skill found now, so 150 "new" marks don't show at once. Each skill that `~/.codex/config.toml` turns off with a `[[skills.config]]` entry starts Off in `skillStates`. This runs once. Hive never writes to the Codex or Claude config files.

## Acceptance criteria

- [ ] On first start, no skill shows "new".
- [ ] On first start, the skills turned off in `~/.codex/config.toml` show as Off.
- [ ] The migration doesn't run again on later starts and doesn't undo the user's choices.
- [ ] A skill added to `~/.agents/skills` after that shows "new" and is On.
- [ ] Opening the Skills page clears the "new" marks, and they stay cleared after a restart.
- [ ] Catalog tests cover the new mark, mark seen, and both migration steps.

## Blocked by

- 20261011-205158 (Claude sessions get only the On skills)
