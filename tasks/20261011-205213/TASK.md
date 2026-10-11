# Skill changes reach open sessions

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat,ready-for-agent

## Parent

20261010-090159 (the spec). Terms are in CONTEXT.md.

## What to build

A change on the Skills page reaches sessions that are already open, without restarting Hive. Claude takes its skill list only when a session starts. So after a change, BeeManager restarts an open Claude runtime with its resume id before the next message. The conversation goes on as before. Engines that read the plan for each thread or turn need no restart.

## Acceptance criteria

- [ ] Turn a skill Off while a Claude bee is open. Its next message runs without that skill, and the conversation goes on.
- [ ] Turn a skill On while a Claude bee is open. Its next message has the skill.
- [ ] Sessions with no skill changes don't restart.
- [ ] A turn that is running isn't stopped. The change applies from the next message.
- [ ] A BeeManager test with the fake engine shows that a state change restarts the Claude runtime with its resume id before the next message.

## Blocked by

- 20261011-205158 (Claude sessions get only the On skills)
