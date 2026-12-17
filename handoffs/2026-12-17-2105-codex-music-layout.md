# Handoff: 2026-12-17 21:05 UTC, Codex

**Starts from:** `a4ded1e` (`main` after PR 16)
**Ends at:** branch `fix/music-peek-lyrics-layout`, draft PR #17

## Done

- Explicit Music navigation clears the hover-preview flag and timers. Leaving a hover preview clears the flag before returning to idle, so reopening Music cannot inherit the compact layout.
- Removed the title tooltip that covered Sophie’s hover preview.
- Hid the Timer shortcut only on the Music page.
- Removed the duplicate music-shaped Lyrics shortcut from the header. Kept the Lyrics control beside the track details, with stable text and expanded state.
- Reduced the lyrics artwork and gave the lyrics text a bounded, scrollable column that wraps long lines.
- Tightened the compact player layout. Its 38 px artwork row, 14 px time/wave row, 36 px control row and 6 px row gaps use 94 px; after the 34 px header offset, about 101 px remain inside the 150 px preview.
- Prevented compact lyric cue sizing from overriding the expanded panel height; cue height is measured again when the panel returns to idle.

## Tested, and how

- `node tests/run-offline.cjs` passed.
- `node tests/lyrics.cjs` passed.
- `node --check ui/island.js`, `node --check ui/music-view.js` and `git diff --check` passed.
- Reviewed the compact preview’s CSS row and padding budget at its 150 px height.
- GitHub WebView-only run [#50158110979](https://github.com/Moon3DEV/Moon/actions/runs/50158110979): island transparency and native hit tests passed; detached layout passed at 100%, 125% and 150%; player transport checks passed.

## Not tested, or broken

- The workflow failed afterward at the known `tests/memory-webview.cjs:28` assertion: four model calls were observed where the test expects one. This is listed in `PLAN.md` and does not involve the Music layout changes.
- GitHub artifact uploads were blocked by the repository’s storage quota, so no WebView screenshots were available.
- The WebView run did not exercise the Music peek or Lyrics panel with real playback. Installer packaging was skipped; no installer was built locally.

## Still in progress (files to leave alone)

- Draft PR #17 is open on `fix/music-peek-lyrics-layout`.
- Leave `ui/agent.js`, `ui/dictation.js` and `ui/moon.css` to the Discord work; leave `ui/conversation.js`, `ui/index.html`, `voice/*` and `tests/*` to the speech work.

## Decisions

- Music page keeps its own compact controls and hides the Timer shortcut; the Timer remains available through the existing tools.
- Keep Lyrics in a single stable location in the player.
- Do not build an installer locally.

## Next step

- Review GitHub Actions for PR #17, inspect any WebView screenshots that it produces, and make any visual adjustments before review/merge.
