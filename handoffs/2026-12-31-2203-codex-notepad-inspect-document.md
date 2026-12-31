# Handoff: 2026-12-31 22:03, Codex

**Starts from:** `9f88b73`, `main` after PR #50
**Ends at:** `fix/notepad-inspect-document`, pushed; GitHub workflow #303 passed; no pull request created

## Done
- Confirmed the user was running Moon `0.45.300`, which includes PR #50.
- Traced the repeated “Inspect Notepad” loop to `InputControl.Inspect`: it listed Edit fields but not Notepad's `ControlType.Document` editor, and it discarded unnamed controls.
- Notepad inspection now includes the Document editor, advertises it as a `type` action, and supplies a fallback label if UI Automation leaves its name blank. The Notepad typing action accepts that fallback label.
- Updated `PLAN.md` with the cause and validation state.

## Tested, and how
- `desktop/build.ps1` compiled `MoonDesktop.exe`; its `--test-window-resolution` check passed.
- GitHub Actions workflow #303 passed offline tests, Rust tests, voice staging and desktop-helper compilation, WebView integration tests, installer packaging, installation and launch.
- GitHub created draft Test build `0.45.303`: https://github.com/Moon3DEV/Moon/releases/tag/untagged-fa8d3719e00d4646051b
- The official latest release remained `v0.45.300`.
- `git diff --check` passed.

## Not tested, or broken
- The exact user task was not run in live Notepad. The workflow build installed and launched Moon but did not exercise this desktop interaction.
- No official release was published.

## Still in progress (files to leave alone)
- KJ's Discord work: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Codex speech work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Khodor-Jarkas's screen-guide work: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- Expose the Notepad Document surface through the existing inspect and type flow rather than add a separate typing path.
- Leave pull-request creation, review and merge to the user.

## Next step
- Install the draft Test build and repeat the compound request. Confirm that Sophie types `mr zidi veut faire des travaux sur les pcs` into a blank Notepad document, calculates `30x30` as 900, and continues without retrying inspection.
