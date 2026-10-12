# Improve UI density and usable chat space using MonoCode as a reference

- STATUS: CLOSED
- PRIORITY: 100
- TAGS: feat

The user supplied screenshots of MonoCode and Hive-dev and asked why MonoCode appears to have more usable room, whether the font explains it, and to track improvements in Tatr.

## Evidence

- [MonoCode reference](./monocode-reference.png)
- [Hive-dev comparison](./hive-comparison.png)
- Related composer focus issue: 20261011-191800.

The screenshots show different states (an active conversation in MonoCode and a new session in Hive), so they do not establish a precise like-for-like transcript density comparison. Visually, Hive spends more space on its welcome composition and session list. Treat MonoCode as a reference for usable space, not a request to copy its wallpaper or styling.

## Analysis

This is primarily a layout and spacing issue, rather than an obviously oversized font:

- `src/mainview/components/ProjectSessions.tsx`: each session uses three lines, `px-3 py-3`, and the list uses `gap-1`. This creates tall rows and limits the number visible at once.
- `src/mainview/App.tsx`: the project sidebar has a default and minimum width of 256 CSS pixels. Together with global navigation it consumes substantial horizontal space; assess both at the same window size before choosing new dimensions.
- `src/mainview/components/Transcript.tsx`: empty content is vertically centered with `my-auto` and `px-6 py-8`. Populated transcripts use `max-w-4xl`, `space-y-8`, and `leading-relaxed`, which also contribute to spare margins and vertical space.
- `src/mainview/components/ChatPane.tsx`: the new-session surface is capped at 46rem, with a large heading, icon, subtitle, path, and starter buttons separated by several margins. This is an intentional welcome layout that uses much more room than a compact chat composer.
- `src/mainview/index.css`: welcome textarea has a 6rem minimum height and 1.125rem padding. An attached image adds another row above the text.
- `src/mainview/components/Composer.tsx`: ongoing-chat composer uses `max-w-4xl` and outer `px-6 pt-3 pb-5`.
- Typography uses the native system font first, with normal 12/14px UI sizes and 15px transcript/welcome input text at a 16px root size. Font metrics and rendering can affect perceived density, but current source points more strongly to padding, row structure, width caps, and line height. Actual zoom/root size was not measured.

## Reproduction

1. Open Hive at a desktop window size similar to the supplied reference.
2. Select a project with several sessions and open a new session.
3. Add an image and type a short two-line prompt.
4. Compare usable chat width, composer height, and visible session count with MonoCode.
5. Also compare populated conversations at matched window sizes and zoom; the supplied screenshots alone do not cover this case.

## Desired outcome

Increase usable conversation space and visible session count while keeping text readable. Prioritize reducing unnecessary padding, welcome-screen spacing, and row height before reducing font size. Review content width caps and sidebar minimum width without making long prose uncomfortable to read. Keep the welcome composer compact with a short draft, then allow it to grow with longer text.

## Acceptance criteria

- Capture before/after comparisons at matching desktop window dimensions and zoom for both new and populated sessions.
- More session entries fit vertically, with model, title, branch, status, and row actions still usable.
- Short drafts, with and without image attachments, leave less unused space in the welcome composer and surrounding layout.
- The populated chat uses available width deliberately and has tighter vertical spacing without sacrificing readability.
- Long prompts, attachment controls, model/permission pickers, and send controls remain accessible at narrower widths.
- Choose the exact density adjustments during triage; avoid a blanket font-size reduction.

## Completion

Implemented the compact layout requested on 2026-10-12:

- Session and project tab bars are 36px tall instead of 48px. Session tab triggers are 28px tall, use 12px text, and cap their width at 160px instead of 208px.
- Session cards use two lines (title and age/status, then model and branch), with 6px vertical padding instead of 12px. Titles use regular 13px text. Hover actions retain their space so titles do not shift underneath them.
- Expanded navigation rows are 32px tall with regular 13px labels. Project sidebar tabs, headers, and list padding are tighter.
- New sidebar defaults are 192px for global navigation and 240px for the project sidebar. Existing saved widths remain respected; the project sidebar can now be resized down to 240px.
- Conversation, composer, and approval prompts share a 60rem maximum width with responsive, symmetrical side margins (6% per side, bounded by 16–64px before the width cap). Message spacing is 20px instead of 32px, and body text remains 14px. The minimap fits in the side margin without shifting the text column.
- The welcome heading, surrounding margins, and starter buttons are smaller. The welcome composer minimum text height is 64px instead of 96px, with matching 12px padding on the textarea and dictation overlay.

Validation: TypeScript and production Vite build pass. Tests: 113 pass, one previously confirmed unrelated failure in `context.test.ts` (slash-command compaction expectations). No process was restarted. The Vite dev server was unavailable on port 5173, so live screenshots, narrow-window interactions, and visual comparison remain unverified; the production build was used to check compilation. The separate composer focus issue remains in 20261011-191800.

Follow-up polish from the populated conversation comparison: restored comfortable chat gutters, aligned the command dropdown to the composer, reduced composer corner radius and context-header height, replaced outlined tab/session selection with neutral fills, and added existing provider icons to tabs. Idle tabs no longer show redundant status hexagons; working and approval indicators remain visible. TypeScript and whitespace checks pass, and all six changed React files plus CSS return HTTP 200 from the running Vite server. These compilation checks do not verify the rendered appearance or narrow-window interactions.
