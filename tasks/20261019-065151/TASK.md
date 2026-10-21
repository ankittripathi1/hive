# Notify when a bee finishes or needs me

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

Hive shows no desktop notice when a bee stops. With many bees running, I have to keep checking each one. t3code does this in `apps/web/src/components/ThreadNotificationCoordinator.tsx`.

## Expected behavior

- When a bee finishes its turn, macOS shows a notice: the bee name, the project, and "Finished".
- When a bee waits for a permission or asks me a question, the notice says "Needs your answer".
- When a bee fails, the notice says "Failed" with a short error.
- Clicking the notice brings Hive to the front and opens that bee's session.
- No notice for the session I am looking at while Hive is focused. I can already see it.
- One notice per event. A bee that streams many messages does not send many notices.
- Settings has one switch to turn notices on or off. It is on by default.

## Done when

- I start two bees, switch to another app, and get one notice for each when they end.
- A permission request in "Ask me" mode gives a "Needs your answer" notice.
- Turning the setting off stops all notices.

## Comments

- 2026-10-19: Built. Notices come from the existing `onAttention` hook in `src/bun/beeManager.ts`; the text is decided in `src/bun/notices.ts`. "Failed" means the session exited with an error while a turn was running, and you did not press Stop. The setting is "Notify me" under Settings > Sessions.
- Limit: Electrobun's `Utils.showNotification` has no click callback. Clicking a notice brings Hive to the front (macOS does this), but it can't open that bee's session. Opening the session needs a click callback in Electrobun first.
- To try: restart with `hutch run dev:hmr` (backend change, HMR is not enough). Start a bee, switch to another app, wait for it to end. Then try a bee in "Ask me" mode that wants to run a command. The first time, macOS may ask to allow notices for Hive.
