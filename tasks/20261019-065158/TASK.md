# Show elapsed time and a status line for a working bee

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

When a bee works, I can't see how long it has been running or what it is doing right now. Hive already tracks times in `src/bun/beeManager.ts`. t3code shows this in `apps/web/src/components/chat/AgentElapsed.tsx` and `ThreadStatusLine.tsx`.

## Expected behavior

- Under the transcript, above the composer, a slim line shows: "Working 2m 14s" and what the bee does now, for example "Running bun test" or "Editing src/App.tsx".
- The timer ticks every second while the turn runs. It starts when I send and stops when the turn ends.
- When the bee waits for me, the line says "Waiting for your answer" and the timer stops.
- When the turn ends, the line shows "Worked 3m 02s" for a few seconds, then hides.
- In the session tabs and the project sidebar, a working bee shows its elapsed time next to its status dot.
- The line does not move the composer up and down while it changes text.

## Done when

- I start a long task and see the timer tick and the current tool change.
- A permission prompt switches the line to "Waiting for your answer".
- The final time matches the "worked" time shown in the run activity group.
