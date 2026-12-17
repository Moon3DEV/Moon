# Handoff: 17 December 2026, 10:02, Freefall fast launch

**Starts from:** `7200397` on `origin/main`
**Ends at:** local commit on `codex/freefall-adaptive-launch`

## Done
- Applied a narrow Freefall-inspired latency improvement to app startup binding in `ui/agent.js`.
- Sophie now checks for the launched app window immediately, then polls on a short adaptive schedule. The existing five-second polling window remains for slower launches.
- The existing app-open permission gate, bound-window check, and user-visible action flow remain in place.
- Confirmed Moon already has local routing for simple actions and fresh observe/act/verify steps, so those paths were not duplicated.

## Tested, and how
- `git diff --check` passed.

## Not tested, or broken
- No automated tests, live app launches, build, or installer were run.
- The speed change is expected to save time when a launched app becomes bindable before the first fixed 500 ms poll; it has not been measured on live launches.

## Still in progress (files to leave alone)
- Leave `AGENTS.md` and `PLAN.md` alone while PR #5 is open and changes those shared planning files.
- The branch has not been pushed and no draft PR was opened.

## Decisions
- Reuse Freefall's “observe early, then wait only as needed” idea without replacing Moon's agent architecture or bypassing permissions and verification.
- Keep the slower-app timeout schedule and existing safety flow intact.

## Next step
- After PR #5 is merged or closed, reread `AGENTS.md` and `PLAN.md`, add the in-progress entry, then test the launch timing with both a fast-opening and slow-opening target app before packaging.
