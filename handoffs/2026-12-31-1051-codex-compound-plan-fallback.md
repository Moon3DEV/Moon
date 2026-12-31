# Handoff: 2026-12-31 10:51, Codex

**Starts from:** `ae12962` (`origin/main`)
**Ends at:** branch `fix/compound-plan-fallback`, draft PR #40

## Done
- Traced the 0.45.253 repro to the local workflow parser: it could keep `Notepad and write hello` inside one `open` target, bypassing the structured planner.
- Requests with a compound app target now go to the structured planner.
- Both `open` and `interact` app targets are checked for appended follow-up commands.
- If a compound target remains after the planner's correction request, Sophie stops before the general-agent fallback. Other plan errors keep their existing fallback behavior.
- The plan schema now says to keep both app-opening and app-interaction targets limited to the app/window name.

## Tested, and how
- `node tests/run-offline.cjs` passed all offline tests.
- A focused test through `tests/phrase-page.cjs` used the user's full Notepad, YouTube, timer and note request. It confirmed the route enters the structured planner; a repeated invalid target runs no task steps and never reaches the general agent; a corrected plan preserves the requested step order.
- `node --check ui/task-router.js`, `node --check ui/intent.js`, `node --check ui/sophia.js`, and `git diff --check` passed.

## Not tested, or broken
- Not retested against a live provider or the installed 0.45.253 app.
- No installer was built. GitHub Actions will validate the pushed branch.

## Still in progress (files to leave alone)
- Discord recipient matching: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Local speech and benchmark work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Screen guide: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- A locally parsed `open` target that includes another action must reach the structured planner, never run as an app name.
- If the provider repeats the invalid app target after one correction request, stop before acting rather than send the same task to the general desktop agent.
- Preserve existing permissions, confirmations, stop behavior, and fallback for unrelated plan errors.

## Next step
- Let GitHub Actions validate draft PR #40, then test the exact request with ChatGPT in Sophie 0.45.253 or a later build. Do not merge until the result is reviewed.
