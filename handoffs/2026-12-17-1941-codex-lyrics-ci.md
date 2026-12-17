# Handoff: 2026-12-17 19:41, Codex

**Starts from:** `22ed8be` (`origin/main`)
**Ends at:** branch `fix/lyrics-test-resizeobserver`, pull request #14

## Done

- Confirmed failed runs #138, #139 and #140 all stop in the offline test job before the installer job starts.
- Traced the shared failure to `tests/lyrics.cjs` loading `ui/music-view.js`: the test VM has no `ResizeObserver` (and no `requestAnimationFrame`).
- Guarded the marquee measurement. In the app, `ResizeObserver` remains in use; window resize and direct-measurement fallbacks cover environments without it.
- Moved the merged PR #13 work from **In progress** to **Done** in `PLAN.md`, and added this branch.

## Tested, and how

- Read GitHub Actions job logs for run numbers 138, 139 and 140.
- `git diff --check` passed.

## Not tested, or broken

- Did not run the offline suite locally. The new push should trigger the repository workflow to run it.
- Installer packaging has not been run by this branch yet.

## Still in progress (files to leave alone)

- PR #14 is open as a draft on `fix/lyrics-test-resizeobserver`.
- `ui/agent.js`, `ui/dictation.js`, and `ui/moon.css` remain reserved for the Discord branch.
- `ui/conversation.js`, `ui/index.html`, `voice/*`, and `tests/*` remain reserved for the speech branch.

## Decisions

- Keep the existing lyrics animation and measure it with available browser APIs. Do not edit the existing test harness.

## Next step

- Review PR #14 and check the GitHub Actions run it starts. No installer was built locally.
