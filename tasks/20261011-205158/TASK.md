# Claude sessions get only the On skills

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

The user turns a skill Off on the Skills page. A new Claude bee (or Queen) does not get that skill. Skills the user did not change stay On.

This ticket adds the skill catalog for file skills from the user's skill folders (`~/.agents/skills`, `~/.claude/skills`) and the project's own skill folders. Two skills with the same name are one entry with one state. States are saved in the `skillStates` map in Hive's config. The map stores only the user's changes, and the default is On. The session plan goes to Claude through the SDK `skills` option. Ollama sessions run on Claude Code, so they get it too. Settings → Skills gets two sections: "Skills" (new, one On/Off switch per row) and "Learned" (the current page, unchanged).

## Acceptance criteria

- [ ] The Skills section lists every file skill with its name, description, and source group.
- [ ] Turning a skill Off saves it in `skillStates` and keeps it after a Hive restart.
- [ ] A new Claude session gets only the On skills. Check with `/context` or the context usage breakdown.
- [ ] With every skill Off, a new Claude session has no skills in its context.
- [ ] Same-name skills show as one row.
- [ ] A SKILL.md that can't be read shows an error on its row and doesn't break the page or a session.
- [ ] The Learned section works as before.
- [ ] Catalog tests use temp folders: default state, saved choice survives restart, name clash, bad file, session plan.
- [ ] A test covers the session plan to Claude `skills` list, including the empty list.

## Blocked by

None (can start immediately).
