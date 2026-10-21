# Polish project navigation and inspector controls

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat

## Changes

- Inspector tabs have matching Lucide icons and compact count badges. Files has a centered empty state.
- Task and diff details have directional Back to tasks / Back to changes controls.
- Active project headings have a subtle background, open-folder icons, and brief disclosure transitions. Collapsed folders retain session-list state and show worker activity.
- Session tabs reveal close controls on hover/focus, keep the active close control visible, and reveal the selected tab horizontally without scrolling the chat.
- Window controls share hit targets and keyboard focus. Hover/disclosure transitions are short and respect reduced motion.
- Fixed the inspector reopening crash: imperative resize could throw `Layout not found for Panel inspector` before panel registration. Default sizing now belongs to the mounted inspector, and axis changes remount only that panel.
- Corrected the transparent theme accent color interpolation syntax.

## Validation

- Reproduced the inspector crash by closing/reopening at desktop width; after the fix the same sequence has no runtime errors.
- Browser checks with actual App and mocked desktop RPC: open 12 sessions, select first/last overflowing tabs, collapse/reopen project, preserve expanded list and draft, show collapsed activity, navigate task/diff back controls, resize from 1440 to 1024, and inspect light/dark themes. No document overflow; chat/composer remained mounted.
- Type check and production build pass. Impeccable detector returned no findings.
- Full suite: 135 pass, one pre-existing slash-command expectation failure in src/bun/context.test.ts.
- Native Electrobun was not exercised; browser fixture did not send messages or edit data through the application.
