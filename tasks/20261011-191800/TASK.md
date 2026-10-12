# Reduce the prominent gold focus highlight on the welcome composer

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: bug,ready-for-agent

The welcome composer gets a prominent gold outline while the user types. The user asked to track this separately or alongside the UI spacing concern.

## Evidence and related work

- [Hive-dev screenshot](../20261011-191757/hive-comparison.png): gold outline around the whole composer, with a caret in the message text.
- Related UI density issue: 20261011-191757.

## Reproduction

1. Open a new project session in Hive's dark theme.
2. Click the welcome composer and type a message; an image attachment is optional.
3. Observe the gold border around the entire composer.
4. Move focus to controls inside the composer, then outside it, and compare the visual states.

## Cause

`src/mainview/index.css` explicitly sets `.hive-welcome-composer .hive-composer:focus-within { border-color: var(--ring); }`. The ring token produces the gold outline in the supplied dark-theme screenshot. `:focus-within` also applies when a footer control inside the composer has focus.

The shared composer in `src/mainview/components/Composer.tsx` already uses a subtler `focus-within:border-foreground/30`; the welcome-only CSS overrides that treatment. The shared `.hive-composer:focus-within` also applies a shadow. This is container focus styling, not selected message text or an error state.

## Expected behavior

Use a quiet, consistent focus treatment for the welcome and ongoing-chat composers. Avoid a prominent gold perimeter during ordinary mouse interaction and typing. Preserve a clearly visible keyboard focus indication for the message field and individual footer controls.

## Acceptance criteria

- Typing in the welcome composer no longer produces the prominent gold perimeter shown in the screenshot.
- Welcome and ongoing-chat composer focus treatments are consistent in light and dark themes.
- Keyboard users can identify the focused message field and footer controls; do not simply remove all focus indicators.
- Focus, blur, and attachment/permission/model control interactions do not change composer dimensions or create a stuck highlight.
- Verify on the running Hive instance without restarting it for CSS-only changes.
