# Rewind to any message, even after switching provider or model

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat

## What happens now

Example: you work with Codex, hit the Codex limit, and switch to Opus. Then you try to rewind to a message you sent to Codex. Hive shows "This message is from an earlier context, so Hive can't rewind to it." The same happens if you copy the message and try again.

Why: rewind uses the provider's own rewind (`BeeManager.rewind` in src/bun/beeManager.ts, around line 222). After `switchProvider`, the new provider starts a fresh session. It only gets a short handoff brief, not the old messages. So Claude's session has no copy of the Codex messages to rewind to. Rewind is blocked when:
- there is no `providerSessionId` yet (switched, but nothing sent since), or
- `handoffBrief` is still waiting to be sent, or
- the message is before `contextStart`.

For an app that runs many agents, this is a real gap. Switching provider is normal (limits, cost, a better model for a task), and rewind should still work.

## What it should do

Hive owns the full transcript. So it can rewind by itself when the provider can't:

1. Cut Hive's blocks to just before the chosen message (same as now).
2. If the message is inside the current provider session, use the provider's native rewind (same as now).
3. If not (the message came from another provider or an older session), close the runtime. Clear `providerSessionId`, and build a new `handoffBrief` from the blocks before the cut. Then put the message back in the composer. The next send starts a fresh session with that brief, using the current provider and model.
4. Add a note block, like "Rewound. The next message starts a new Opus session with a summary of the chat up to here."

Keep these rules:
- Messages hidden by /clear or /new stay blocked. That history was cleared on purpose and must not come back in a brief (see the tests in beeManager.test.ts and context.test.ts).
- Files the agent changed stay as they are, same as the native rewind.
- Delete the old provider session only if the native rewind made a new one, same as now.

## Tests

- Switch Codex to Claude, send one message, then rewind to a Codex-era message. Blocks are cut, the brief is rebuilt from the earlier blocks only, and the next send carries it.
- Switch, then rewind before sending anything. This works and the brief is rebuilt.
- Rewind to a message before /clear is still refused.
