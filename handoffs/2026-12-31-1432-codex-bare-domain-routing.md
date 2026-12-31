# Handoff: 2026-12-31 14:32, Codex

**Starts from:** `b1064d9` on `fix/task-action-verification`
**Ends at:** `fix/task-action-verification`, PR #41

## Done
- Diagnosed the new compound-task trace: the model returned `open` with target `youtube.com`, so `plannedStep` sent it to the app launcher instead of the verified browser navigation path.
- Treat bare domains and URLs as browser navigation even when the planner labels them `open`.
- Keep executable app targets such as `notepad.exe` on the app-launch path.
- Updated planner instructions and the plan-repair prompt to use `navigate` for URLs and bare domains.
- Updated `PLAN.md` with the additional routing fix.

## Tested, and how
- JavaScript syntax checks passed for `ui/intent.js` and `ui/sophia.js`.
- A focused Node harness verified `youtube.com`, `www.youtube.com` and full URLs become `navigate`, while `notepad.exe` remains `open`.
- `node tests/task-router.cjs` and `node tests/request-flow.cjs` passed.
- `git diff --check` passed.

## Not tested, or broken
- No live YouTube or Notepad session was run.
- The full offline suite was not rerun for this routing-only change; GitHub Actions will run it after push.
- No Windows Rust build was run because `cargo` is unavailable in this shell. The installer packaging check remains skipped; no installer was built.

## Still in progress (files to leave alone)
- Keep PR #41 as a draft and do not merge.
- KJ's Discord branch and Khodor-Jarkas's screen-guide work remain separate. This delta changes only `ui/intent.js`, `ui/sophia.js`, `src-tauri/src/desktop_plan.rs`, `PLAN.md` and this handoff.

## Decisions
- A website domain should use Moon's existing browser navigation and destination-window verification path, not the Windows installed-app launcher.
- Preserve existing confirmations, permissions, stop controls, app target handling and safety checks.

## Next step
- Commit and push this routing fix to PR #41; review its offline check. Keep the PR draft, do not build an installer and do not merge.
