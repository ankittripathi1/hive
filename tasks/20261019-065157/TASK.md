# Prompt history with the up arrow

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

I often want to resend or fix a prompt I just sent. Today I have to scroll up and copy it. t3code has this in `apps/web/src/components/chat/composerPromptHistory.ts`.

## Expected behavior

- In an empty composer, Up fills in my last sent prompt in this session. More Up goes further back. Down goes forward, and past the newest it clears the box.
- Up only acts on history when the cursor is on the first line. In a multi-line prompt, Up moves the cursor like normal.
- When the slash menu is open, Up/Down still move in the menu, like today.
- If I typed something and then go into history, Down past the newest gives back my typed text.
- History is per session and comes from the messages I sent in the transcript, so it survives a restart.
- Attachments are not brought back. Only the text.

## Done when

- I send three prompts, press Up three times in an empty composer, and see them newest first.
- Editing a recalled prompt and sending it sends the edited text.
- Slash menu keys still work as before.
