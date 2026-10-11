# Manual skills and the composer menu

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

The user can set a file skill to Manual. The agent doesn't see a Manual skill, but the user can call it with `/name task` in the composer. Hive then sends the skill's SKILL.md text with the task as one user message. The composer's `/` menu shows On skills, shows Manual skills with a "manual" tag, and hides Off skills. Calling an Off skill by typing its name gives an error that points to the Skills page. `/skills` opens the Skills page.

## Acceptance criteria

- [ ] Each file skill row on the Skills page has a three-way control: On, Manual, Off.
- [ ] A Manual skill is not in a new Claude session's context.
- [ ] The `/` menu hides Off skills and tags Manual skills "manual".
- [ ] `/name task` for a Manual skill sends the SKILL.md text and the task. The transcript shows what the user typed.
- [ ] When two skills share a name, the project folder's text is used.
- [ ] `/name` for an On skill works as it does today.
- [ ] `/name` for an Off skill is rejected with an error that names the Skills page.
- [ ] `/skills` opens the Skills page.
- [ ] BeeManager tests with the fake engine cover menu filtering, Manual text sending, and Off rejection.

## Blocked by

- 20261011-205158 (Claude sessions get only the On skills)
