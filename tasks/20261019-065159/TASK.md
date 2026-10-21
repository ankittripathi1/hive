# Toasts for short app messages

- STATUS: OPEN
- PRIORITY: 100
- TAGS: feat,needs-triage

Hive has no common way to show a short message like "Copied" or "Commit failed". Each place does its own inline text, or shows nothing. t3code uses toasts across the app. Sonner is a small React toast library that fits.

## Expected behavior

- A toast shows at the bottom right, over the app, for about 4 seconds, then fades out.
- Kinds: success, error, and info. Errors stay until I close them or click them.
- Hover pauses the timer. A close button is on each toast.
- At most three show at once. Older ones stack behind.
- Toasts follow the current Hive theme in light and dark.
- First places to use them: copy actions, git commit/push results, bee failed to start, file save errors.
- Toasts are for short news only. Things I must answer still use the approval card or dialogs.

## Done when

- Copy in the transcript shows "Copied".
- A failed git push shows an error toast with the reason.
- Toasts look right in every theme.
