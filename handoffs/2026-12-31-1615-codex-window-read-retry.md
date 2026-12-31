# Handoff: 2026-12-31 16:15, Codex

**Starts from:** `e59bec4`, the merge of PR #43 on `main`
**Ends at:** `fix/retry-window-read-race`, PR #44

## Done
- Retry one screen snapshot when the same bound foreground window changes title or client geometry during the read.
- Keep aborting immediately if foreground focus moves to another window; abort if the second snapshot is unstable too.
- Update `PLAN.md` with the screen-read race follow-up and mark the timer chat flow done.

## Tested, and how
- `git diff --check` passed.
- GitHub Actions `Run offline tests` passed on code commit `358cd47`.

## Not tested, or broken
- The offline fixture suite does not compile the desktop helper; no local helper build was run.
- No live Opera GX navigation or screen-read session was tested.
- No installer build was run.

## Still in progress (files to leave alone)
- KJ's Discord work: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Codex speech work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Khodor-Jarkas's screen-guide work: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- A same-window title or size change gets one fresh read, so transient browser loading changes can settle.
- A foreground change remains a hard stop, preserving the original safety boundary.

## Next step
- Review PR #44. After merge and update, retry the same compound request and confirm Opera stays the target while its page loads.
