# Handoff: 2026-12-17 18:19, Codex

**Starts from:** 1431eb4
**Ends at:** design/sophie-reference, draft PR #12

## Done
Reworked the shared liquid surface, listening preview, transcript review, chat and inline playback, music and lyrics, tools, settings, confirmations and game layouts. Added session checklists and a four-column calculator with expandable scientific controls. Kept game options, puzzles and the original permission and transport handlers.

## Tested, and how
- node tests/run-offline.cjs passed. The first run caught a listening-state CSS conflict with lyrics. Fixed and reran.
- Compared 34 browser screenshots with the five concept boards using an isolated Chromium browser, simulated Tauri services and sample data. Local review files stay outside Git.
- Checked SVG opening and pointer changes across panels, dialogs, game options, puzzles and detached player and chess, plus motion off.
- Checked detached timer, notes, calculator, chess and music at 100%, 125%, 150% and 175% device scale. Fixed keypad overflow. Verified Wordle stats height at each scale.
- git diff --check passed.

## Not tested, or broken
No installer build, native WebView2, real microphone, media session, screenshot capture or external action testing. Browser emulation cannot establish native click regions or desktop performance. The watching cursor overlay remains native. The artwork and lyric text in the review are fixtures.

## Still in progress (files to leave alone)
Draft PR #12 awaits review. See the design/sophie-reference row in PLAN.md for the UI files.

## Decisions
Keep the existing one-second transcript review, actual media capabilities, lyric timing adjustments, timer presets and game controls. No fabricated handles, playback capabilities or chess clocks. Utility panels settle into a single card after the drop. The games menu includes all five games.

## Next step
Review the comparisons and verify native window clipping, keyboard focus, live transport, screen attachments and reduced motion on Windows before merging. Leave packaging to GitHub Actions.
