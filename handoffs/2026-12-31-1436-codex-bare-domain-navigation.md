# Handoff: 2026-12-31 14:36, Codex

**Starts from:** `e21c93f`, the merge of PR #41 on `main`
**Ends at:** `fix/bare-domain-workflow-navigation`, draft PR #42

## Done
- Add a fallback that turns a bare domain or URL returned as `open` into the existing browser `navigate` step.
- Keep executable targets such as `notepad.exe` on the app-launch path.
- Update the desktop plan and correction prompt to say that URLs and bare domains use `navigate`.
- Update `PLAN.md` with the current follow-up.

## Tested, and how
- `node --check ui/intent.js` and `node --check ui/sophia.js` passed.
- A focused Node harness verified `youtube.com`, `www.youtube.com` and a full YouTube URL become `navigate`, and `notepad.exe` stays `open`.
- `node tests/task-router.cjs` and `node tests/request-flow.cjs` passed.
- GitHub Actions `Run offline tests` passed; installer packaging was skipped.
- `git diff --check` passed.

## Not tested, or broken
- No live browser, YouTube or Notepad session was run.
- The full offline suite was not run locally for this routing-only change; GitHub Actions passed the suite.
- No Windows Rust compilation or installer build was run. `cargo` is not available in this shell, and installer packaging remains skipped.

## Still in progress (files to leave alone)
- PR #42 can be marked ready for review; do not merge it.
- Leave KJ's Discord files and Khodor-Jarkas's screen-guide files alone.

## Decisions
- A website domain should use Moon's browser navigation and destination-window verification path, not Windows app launch.
- Preserve existing app launches, permissions, confirmations and stop controls.

## Next step
- User reviews PR #42 and decides whether to merge. Do not build an installer or merge.
