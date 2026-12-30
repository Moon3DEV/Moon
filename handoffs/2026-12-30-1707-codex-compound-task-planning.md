# Handoff: 2026-12-30 17:07, Codex

**Starts from:** `b23dddc` (`origin/main`)
**Ends at:** branch `fix/compound-task-planning`, draft PR #39

## Done
- Clarified the shared desktop plan schema: each action is a separate step, and an `open` target contains only an app name or address.
- Added a preflight guard for `open` targets that include a follow-up command, such as `Notepad write hello`.
- Sophie now asks the selected provider for a corrected complete plan before running any action. The correction explains how to split app opening from typing and preserve the remaining request order.
- Existing invalid timer and other safety plan behavior remains unchanged; only compound `open` targets trigger this retry.

## Tested, and how
- `node --check ui/intent.js` and `node --check ui/sophia.js` passed.
- `node tests/ai-tools.cjs` passed.
- `node tests/run-offline.cjs` passed all offline tests.
- The real page harness was given a bad `Notepad write hello` target followed by a corrected plan. It rejected the bad plan before execution and accepted the corrected plan on the second model call.
- A focused check covered compound commands (`write`, `type`, `go`) and confirmed that `YouTube Music` is not treated as a follow-up command.
- `git diff --check` passed.

## Not tested, or broken
- Not retested with a live ChatGPT or Groq connection in the installed app.
- No installer was built. `cargo` is not available in this shell; GitHub Actions will need to perform the Rust build.
- The separate Opera GX window-verification failure from the user's example.com test is not addressed here.

## Still in progress (files to leave alone)
- Discord recipient matching: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Local speech and benchmark work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Screen guide: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- A plan is checked before any app action runs. Typing remains a separate requested step and goes through the existing desktop agent and permission flow.
- Do not retry other invalid plan types; their existing refusal behavior stays in place.
- Keep PR #39 in draft for review. Do not merge it.

## Next step
- Let GitHub Actions validate the pushed branch, then review the corrected large multi-step request with live ChatGPT and Groq before merging.
