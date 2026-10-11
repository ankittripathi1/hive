# Plugin and built-in skills

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

The Skills page also lists plugin skills and built-in skills.

- Plugin skills come from installed plugin skill folders. They use `plugin:skill` names, sit in one group per plugin, and start Off. Each plugin group has a "turn all off" button.
- Built-in skills (like `simplify` or `security-review`) have no file Hive can read. Their names come from the engines: Claude's context usage breakdown and Codex's `skills/list` system skills. They start On and offer only On and Off, because Hive can't send their text for Manual.

The page also gets a search box by name, and counts of On, Manual, and Off skills.

## Acceptance criteria

- [ ] Plugin skills show in one group per plugin and start Off.
- [ ] "Turn all off" sets every skill in that plugin group to Off.
- [ ] Turning one plugin skill On gives it to new sessions.
- [ ] Built-in skills show in their own group, start On, and offer only On and Off.
- [ ] Turning a built-in skill Off hides it from new Claude sessions.
- [ ] Search filters rows by name.
- [ ] The page shows On, Manual, and Off counts.
- [ ] Catalog tests cover plugin defaults, group turn-off, and built-in skills from a fake engine list.

## Blocked by

- 20261011-205158 (Claude sessions get only the On skills)
