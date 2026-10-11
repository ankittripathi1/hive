# Remove the right pane (Changes and Files)

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat

The right pane (CodePane.tsx) repeats the left sidebar Changes tab, and its Files tab is not useful. Remove the whole right pane and the button that opens it. Use the left Changes tab only.

Watch out: the left Changes tab (Changes.tsx, useGit in App.tsx) only watches the main project folder. The right pane is the only place that shows a worktree bee's branch before merging. So the left Changes tab should show the selected bee's worktree and its branch diff (against its base) when a worktree bee is open. Otherwise there is no way to review bee work in Hive before merging.

Delete code that only the right pane used (for example FileTree, FileViewer, listFiles/readFile/getDiff RPCs) if nothing else needs it.

The later spacing/layout request adds an on-demand file/diff preview beside the
chat. It does not restore the duplicate Changes browser or the removed file tree;
source control remains in the project sidebar.
