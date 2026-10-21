# Add a todo/task list in the ui

- STATUS: OPEN
- PRIORITY: 200
- TAGS: feat

Add a Task list in the ui so that we can discuss with the agents what are the thigns we need to do and then keep a list and when the task it done either the agent will mark it done them selves of we can mark them done.

usecase: So i was thinking 
let's assume I'm working on a feature and in that future the ai suggeste some steps to do like do step 1 and then step 2 and then step 3 and this feature will be created or something 
but i want to go deep in the first step and understand how that is done and what are the decisions i should think more about in that part and then i want to do the same for the step 2.
In this scenario the lists of stps which we want to do goes so much above the chat we have to scroll up to go and get the step2

with this feature the agent can add this in the todos and mark them done when i have dicussed it with agent and implemented the step.

## Agreed behavior — 2026-10-16

These are conversation-owned discussion topics and reminders, not the agent's implementation checklist. Adding a topic never creates a Tatr task. Discussion topics can exist before a feature is finalized, independently of any task selected in the Tasks tab.

- [x] Store discussion topics with each conversation; preserve draft topics before the first message.
- [x] Show a floating panel at the top right, with a persistent To-dos button to reopen it.
- [x] Keep the empty panel hidden until opened; reveal newly added topics without moving the composer.
- [x] Let the user add, edit, delete, discuss, check and uncheck topics.
- [x] Give Codex, Claude and Ollama conversation-scoped tools to read and update topics, and supply current topics in message context.
- [x] Stop automatically pinning Tatr tasks or injecting task-closing instructions from this UI.
- [x] Verify persistence, agent/UI changes, validation and conversation isolation with focused tests.
- [ ] Add agent editing support in OpenCode (its adapter does not expose Hive's custom tools; manual controls and topic context work).
- [ ] Verify floating-panel interactions visually in the running desktop app after loading the new Bun backend.

Implementation remains open for the two items above. Existing Tatr task files and their checklists are preserved; they are not automatically imported into discussion topics.
