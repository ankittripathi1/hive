# Going back to a project from the Queen opens an extra new session tab

- STATUS: OPEN
- PRIORITY: 100
- TAGS: bug

Steps: work in a project session, open the Queen, then go back to the project.

What happens: Hive opens a new empty session tab. It also opens the old session again on its own.

What should happen: the project looks the same as when you left it. Same tabs, same selected tab, no extra new session tab.

Where to look: tab and selection state in src/mainview/App.tsx (the fallback to `{ kind: "new" }` when a project opens, and how tabs are restored).
