# Remove all the skills from the harness add the skills in the hive harness itself

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat,not-planned

We can remove the skills which are specifically added to the claude and codex and add those skills in the hive harness and then create an UI for the skills where we can enable only the required skills and keep other disabled.

With this we would not be fillin all the context with random skills which are not required.

Terms (Skill, Skill state, On, Manual, Off, Learned skill, Composer) are in CONTEXT.md.

## Problem Statement

Every session in Hive gets every skill the user has installed. Today that is 156 skills and about 10,000 tokens, in each Claude session, before the user types anything. Codex and OpenCode load the same skills. Most of these skills are not needed for the work in front of the agent. The user can't choose which skills an agent sees from inside Hive. Turning skills off in Claude Code or Codex settings would also change the `claude` and `codex` CLIs outside Hive, which the user still uses.

## Solution

Hive decides which skills each agent gets. Every skill has one skill state:

- **On**: the agent sees the skill and may use it by itself.
- **Manual**: the agent does not see the skill. The user calls it with `/name` in the composer, and Hive sends the SKILL.md text with the message.
- **Off**: hidden from every agent and from the composer.

The skill files stay where they are. Hive only filters what it passes to each session, so the CLIs outside Hive do not change. One global list applies to the Queen, every bee, and every engine. The Skills page in Settings shows every skill with its state. It also keeps the current Learned skills section.

## User Stories

1. As the user, I want each Hive session to get only the skills I chose, so that the agent's context stays small.
2. As the user, I want my skill files to stay where they are, so that `claude` and `codex` in my terminal keep working the same way.
3. As the user, I want one Skills page that lists every skill Hive found, so that I can see what my agents may get.
4. As the user, I want each skill to show its name, short description, and where it comes from, so that I know what it is before I change it.
5. As the user, I want to set a skill to On, so that the agent can use it by itself.
6. As the user, I want to set a skill to Manual, so that it costs no context until I call it.
7. As the user, I want to set a skill to Off, so that no agent and no composer menu shows it.
8. As the user, I want my choice to apply to Claude, Codex, and OpenCode at once, so that I don't set the same skill three times.
9. As the user, I want my choice to apply to the Queen and every bee, so that there is one list to think about.
10. As the user, I want skills from `~/.agents/skills` to start On, so that Hive works like before until I change something.
11. As the user, I want skills from `~/.claude/skills` and from a project's own skill folders to start On, so that skills I put there myself keep working.
12. As the user, I want built-in Claude Code and Codex skills to start On, so that common tools like `simplify` keep working.
13. As the user, I want plugin skills to start Off, so that a plugin with 30 skills doesn't fill my context without me choosing it.
14. As the user, I want skills grouped by where they come from, so that I can scan a long list fast.
15. As the user, I want a "turn all off" button on each plugin group, so that I can drop a whole plugin in one click.
16. As the user, I want a skill I install later to start On with a "new" mark, so that I notice it and can decide.
17. As the user, I want the "new" marks to clear when I open the Skills page, so that the mark means "not seen yet".
18. As the user, I want to search the skill list by name, so that I can find one skill among 150.
19. As the user, I want to see how many skills are On, Manual, and Off, so that I know how lean my sessions are.
20. As the user, I want the composer's `/` menu to show On and Manual skills, so that I can call any skill I allowed.
21. As the user, I want Manual skills tagged "manual" in the `/` menu, so that I know the agent can't see them by itself.
22. As the user, I want Off skills missing from the `/` menu, so that the menu shows only what I can use.
23. As the user, I want `/name task` on a Manual skill to send the skill's text with my task, so that the agent follows the skill for this message.
24. As the user, I want `/name` on an On skill to work the way it does today, so that nothing changes for skills I use often.
25. As the user, I want a clear error when I call an Off skill by typing its name, so that I know why nothing happened.
26. As the user, I want a change on the Skills page to apply to new sessions and to the next message in open sessions, so that I don't have to restart Hive.
27. As the user, I want two skills with the same name to show as one entry with one state, so that I don't get confusing duplicates.
28. As the user, I want skills I already turned off in my Codex config to start Off in Hive, so that my old choice isn't lost.
29. As the user, I want the Learned skills section to work as it does today, so that this change doesn't break learned skills.
30. As the user, I want `/skills` in the composer to open the Skills page, so that I can change states from a session.
31. As the user, I want a skill whose SKILL.md can't be read to show an error on its row, so that one bad file doesn't break the page or a session.

## Implementation Decisions

- **New skill catalog module.** It is the one place that knows about skills and their states. Its interface:
  - list every skill: name, description, source group, SKILL.md path (when there is a file), state, and a "new" flag;
  - set the state of one skill, or of every skill in one plugin group;
  - mark all skills as seen;
  - give the session plan for one project folder: the names of On skills, and the Manual skills with their SKILL.md text.
  It reads the folders and engine lists given to it, so tests can pass temp folders and fake lists.
- **Where skills come from.** File skills: the user's skill folders (`~/.agents/skills`, `~/.claude/skills`), the project's own skill folders, and installed plugin skill folders. The catalog reads name and description from each SKILL.md front matter. Built-in skills have no file Hive can read. Their names come from the engines: Claude's context usage breakdown lists each skill with its source, and Codex's `skills/list` marks system skills.
- **Skill identity is the name.** Plugin skills use `plugin:skill`, the same form Claude uses. When two file skills have the same name, they are one entry with one state. For Manual text, the project folder wins over the user folders.
- **Storage.** Add two keys to `~/.hive/config.json`:
  - `skillStates`: a map from skill name to `"on" | "manual" | "off"`. It holds only the user's own choices. A skill not in the map takes its default state from its source.
  - `seenSkills`: the names the user has seen on the Skills page. A skill not in this list is "new".
  The existing config loader already fills missing keys with defaults, so older config files keep working.
- **Default states by source.** User folders, project folders, and built-in skills start On. Plugin skills start Off. The defaults are not written to the file. The file only stores changes.
- **Built-in skills are On or Off only.** Hive can't read their text, so Manual is not offered for them.
- **Migration (first start after this change):**
  - when `seenSkills` is missing, fill it with every skill found now, so the first start doesn't mark 150 skills "new";
  - each skill that `~/.codex/config.toml` turns off with a `[[skills.config]]` entry starts Off in `skillStates`;
  - Hive never writes to the Claude or Codex config files.
- **Engine integration.** Session extras get the session plan. Each engine turns it into its own form:
  - **Claude (and Ollama, which runs on Claude Code):** the SDK `skills` option gets the list of On names. An empty list gives the agent no skills. Tested: `["tdd"]` brings the skill context from 156 skills (about 9,950 tokens) down to 1 skill (52 tokens), and it hides built-in skills too.
  - **Codex:** the thread's config overrides get a `skills.config` entry for every known skill: `enabled: true` for On, `enabled: false` for Manual and Off. Hive sets every skill so its list wins over `~/.codex/config.toml`.
  - **OpenCode:** the permission rules deny the `skill` permission for every name, then allow each On name.
- **Composer menu.** Engines still report every skill in their command lists. Claude's `supportedCommands()` ignores the `skills` filter. So BeeManager filters the merged list: it drops Off skills, keeps On skills, and adds the tag `manual` to Manual skills. The `SlashCommand` type gets an optional field for this tag.
- **Calling a Manual skill.** When the message starts with `/name` and `name` is Manual, BeeManager sends the SKILL.md text, then the rest of the user's message, as one user message. The transcript shows what the user typed. When `name` is Off, BeeManager rejects the message with an error that names the Skills page.
- **When changes apply.** New sessions read the plan at start. For an open session, a state change applies when the runtime restarts. Claude takes `skills` only at start, so BeeManager restarts the runtime with its resume id before the next message after a change. The other engines read the plan for each new thread or turn.
- **Skills page.** The current Settings → Skills page gets two sections:
  - **Skills**: grouped by source, with a three-way state control per row, a "turn all off" button per plugin group, a search box, and On / Manual / Off counts;
  - **Learned**: the current learned skills list, unchanged.
  Opening the page marks every skill as seen.
- **`/skills`** opens this page.
- **Code names.** Code and RPC names use "learned skill" for the old store from now on. Renaming the existing store's types is allowed but not needed. New names must not use "Hive skill".

## Testing Decisions

- Good tests check what a caller sees: the list, the state, the session plan, the message sent to an engine. They do not check private helpers or file layout.
- **Skill catalog (main seam).** Use temp folders with SKILL.md files and fake engine skill lists, like the existing learned skill store tests. Cover:
  - default state by source (user, project, built-in, plugin);
  - a saved choice overrides the default and survives a restart;
  - a new skill is On and "new", and marking seen clears it;
  - a same-name clash gives one entry, with the project text used for Manual;
  - a bad SKILL.md is skipped and listed as an error, not thrown;
  - "turn all off" for a plugin group;
  - the first-start migration: seen list filled, Codex-disabled skills Off;
  - the session plan: On names only, Manual with text, Off absent.
- **Engine translation.** Small pure functions in each engine, tested like the existing Codex `turnInput` and OpenCode `permissionRules` tests:
  - plan → Claude `skills` list (including the empty list);
  - plan → Codex `skills.config` entries;
  - plan → OpenCode permission rules.
- **BeeManager.** Use the existing fake engine in the BeeManager tests:
  - the merged command list drops Off skills and tags Manual ones;
  - `/name task` for a Manual skill sends SKILL.md text plus the task;
  - `/name` for an Off skill is rejected;
  - a state change restarts a Claude runtime before the next message.
- No UI tests. Check the Skills page by hand in the running app.

## Out of Scope

- Per-project skill states (later).
- A leaner skill list just for the Queen (later, with per-project states).
- Editing and deleting SKILL.md files from Hive. That is task 20261011-191351.
- Installing, updating, or removing skills or plugins.
- Changing how learned skills are stored, chosen, or shown.
- Changing the skill settings of the `claude` and `codex` CLIs outside Hive.

## Further Notes

- Check during the build: the Codex thread config override takes a `skills.config` list with `name` selectors. The app-server's skill config write call takes `name` or `path`, but that call writes the global config file, so Hive must not use it. If the per-thread override can't take a list, fall back to a path selector for each skill.
- Check during the build: OpenCode hides denied skills from the model's skill list, and doesn't only block them when called.
- Codex plugin skills may use a different name form than `plugin:skill`. Map them to the same name when the plugin and skill names match.

## Why closed

Dropped on 2026-10-12. Three tickets were built (Claude sessions get only On skills, Manual skills with the composer menu, skill changes reach open sessions), then reverted. The idea wasn't worth it. Claude now has its own skill settings (`skillOverrides`, `disableBundledSkills`), and harnesses like T3 Code leave skill on/off to each provider.
