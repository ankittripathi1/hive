# Command palette with Cmd+K

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

Hive has shortcuts but no one place to find a bee, a project, or an action. t3code has this in `apps/web/src/components/CommandPalette.tsx`.

## Expected behavior

- Cmd+K opens a search box in the middle of the window, from anywhere in Hive.
- Typing filters a single list with fuzzy match. Groups: Sessions (bees), Projects, Actions.
- Sessions show bee name, project, and status (working, waiting, done).
- Actions include: new session, toggle terminal, open settings, open notes, open tasks, switch theme.
- Up/Down moves the selection, Enter runs it, Esc closes.
- With an empty search, it shows recent sessions first.
- Each action shows its shortcut on the right if it has one.

## Done when

- From any view, Cmd+K, type part of a bee name, Enter, and that session opens.
- Every listed action works from the palette.
- Typing in the composer is not broken. Cmd+K still opens the palette when the composer has focus.
