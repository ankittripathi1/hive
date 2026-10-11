# OpenCode sessions follow the skill list

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

A new OpenCode bee gets only the On skills. Hive's OpenCode permission rules deny the `skill` permission for every name, then allow each On name. The rules for each access level (ask, edits, auto, all) keep working as before.

First check that OpenCode hides a denied skill from the model's skill list, and doesn't only block it when called. If it only blocks it, write down how many tokens the hidden skills still cost, and tell the user before going further.

## Acceptance criteria

- [ ] A new OpenCode session can use On skills and can't use Manual or Off skills.
- [ ] Access level rules (ask, edits, auto, all) still behave as before.
- [ ] The task notes whether OpenCode hides denied skills from the model.
- [ ] A test covers the session plan to OpenCode permission rules, next to the existing `permissionRules` tests.

## Blocked by

- 20261011-205158 (Claude sessions get only the On skills)
