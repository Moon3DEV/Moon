# Handoff: 2026-12-31 19:45, Codex

**Starts from:** `1338ddf`, latest `main` (PR 48 merged)
**Ends at:** `fix/notepad-unicode-entry`, pushed; no pull request created

## Done
- Confirmed the timer-first route extracts `Exercise numéro 2 à faire` intact from the quoted request using an isolated Node check.
- Added a Notepad-only `WM_UNICHAR` path that sends Unicode code points directly to the focused control. It checks the focused control and foreground window, and keeps the existing `SendInput` path as a fallback for controls that decline `WM_UNICHAR`.
- Kept generic text-field entry, permissions, and the update implementation unchanged.
- Updated `PLAN.md` with the live Notepad verification still pending.

## Tested, and how
- `node tests/run-offline.cjs` passed, including `tests/updates.cjs`.
- GitHub Actions workflow #293 passed: offline tests, Rust tests, voice runtime staging, C# desktop-helper compilation, WebView integration tests, installer packaging, installation and launch.
- GitHub created draft Test build `0.45.293` for this branch after checks passed. The latest official release stayed `v0.45.290`.
- `git diff --check` passed.

## Not tested, or broken
- Exact accented text was not verified in a live Notepad window after this change. The user should test the new draft build before merge.
- No official release was published.

## Still in progress (files to leave alone)
- KJ's Discord work: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Codex speech work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Khodor-Jarkas's screen-guide work: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- Use `WM_UNICHAR` for Notepad so its focused edit control receives Unicode code points directly; fall back only when the control declines the support probe.
- Preserve existing `SendInput` behavior for all generic text fields and for Notepad controls that do not support `WM_UNICHAR`.
- Leave PR creation, review and merge to the user.

## Next step
- Install draft Test build `0.45.293` and repeat `Set a timer for 1 minute, open Notepad, write “Exercise numéro 2 à faire”, then open YouTube`. Confirm the exact text appears before merging.
