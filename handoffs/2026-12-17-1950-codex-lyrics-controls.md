# Handoff: 2026-12-17 19:50 UTC, Codex

**Starts from:** `c4ad82e` (`main` after PR 15)
**Ends at:** branch `fix/lyrics-pdf-music-controls`, draft PR #16

## Done
- Long current lyric cues wrap in full instead of scrolling or ending in an ellipsis; the capsule height follows the wrapped text.
- Raised the file and PDF limit to 20 MB and corrected the README.
- Moved the compact music preview's transport controls into a larger row below the track and progress; made the full-player arrow a clear circular header button.
- Kept Music, Games and Settings shortcuts visible while a named panel is open.
- Made the liquid bridge larger and adaptive for shorter panels, and kept the main island's subtle reactive wave moving while full motion is enabled.
- Changed Sophie's moon eyes to white.
- Left updater code and installer workflow unchanged.

## Tested, and how
- `git diff --check` passed.
- GitHub Actions offline suite passed on `da8ec45`. Its first run on `21002e4` found that the test DOM stub lacks `hasAttribute()`; cue state is now tracked locally, and the rerun passed. No test files were changed.
- Installer packaging was skipped because the PR is still a draft; no local installer was built.

## Not tested, or broken
- The new proportions and click targets still need a live WebView review.
- A 20 MB PDF was not imported, and music playback was not checked live.

## Still in progress (files to leave alone)
- PR #16 awaits review and CI: https://github.com/Moon3DEV/Moon/pull/16
- Leave the Discord and speech branch files alone: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`, `ui/conversation.js`, `ui/index.html`, `voice/*` and `tests/*`.

## Decisions
- Use a 20 MB cap for the shared file picker and local PDF extraction.
- Keep the new wave animation inside Sophie's existing full-motion preference.
- Do not build the installer locally; publishing remains on GitHub Actions.

## Next step
- Review PR #16 and its GitHub Actions results, then merge if they pass. Main will publish the installer automatically after merge.
