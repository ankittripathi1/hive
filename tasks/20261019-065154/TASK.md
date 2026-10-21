# Queue messages as well as steering a busy bee

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

Today, sending a message while a bee works always steers it. Sometimes I want the bee to finish first and then do the next thing. t3code has both, in `apps/web/src/components/chat/QueuedRunsControl.tsx` and `queuedMessageEdit.ts`.

## Expected behavior

- While a bee is busy, Enter queues the message. A second key (for example Cmd+Enter) steers right away. The send button shows which one will happen.
- Queued messages show as a small list above the composer, in order.
- I can edit, delete, or move up/down a queued message before it is sent.
- I can turn a queued message into a steer with one click.
- When the bee ends its turn, Hive sends the first queued message by itself. The rest wait for the next turn.
- If the bee fails or I press Stop, the queue pauses. It does not send by itself. I can resume or clear it.
- The queue survives switching sessions. It does not need to survive an app restart.
- The sent message shows in the transcript as "from queue".

## Done when

- I queue three messages on a busy bee, and they run one per turn, in order.
- Editing a queued message changes what gets sent.
- Stop pauses the queue and nothing is sent until I resume.
