# Handoff: 2026-12-22, Khodor-Jarkas

**Starts from:** 45a20bd (main, after PR 30)
**Ends at:** branch `feat/phrase-tests`, draft pull request

## Done
- **Phrase test set** (priority 5, step 1). `tests/phrases.txt` lists 133 things people say and what should happen. `tests/phrase-page.cjs` loads the real page scripts on a fake screen and submits each phrase as the chat box does; `tests/phrases.cjs` scores it as right, left to the AI, or wrong. It is part of `tests/run-offline.cjs` and fails only when a phrase goes wrong that was not already a known miss.
- **Questions no longer control the computer** (part of step 2). Any sentence with a word like open, play, watch or message used to start the agent on the front window: "what does open source mean", "why do people watch horror movies", "I need to close my bank account". These now go to the AI, which can still plan computer steps itself. Questions about something on the screen, or "on Spotify", still go to the agent.
- "Open Chrome", "open Edge", "open Brave" and "open Opera" open that browser. "Open Chrome" opened the browser chosen in Settings.
- The reminder help text no longer shows broken characters.

| | Right | Left to the AI | Wrong |
|---|---|---|---|
| main (45a20bd) | 81 | 26 | 26 |
| this branch | 96 | 26 | 11 |

## Tested, and how
- `node tests/run-offline.cjs`: all pass, including the new test.
- The same phrases were run on main's page for the comparison above (`PHRASE_UI` points the test at another copy of `ui`).

## Not tested, or broken
- The test shows where a request goes, not whether the agent or the AI then does it well. No real AI was called.
- Not tried in the installed app.
- The 11 known misses are the lines with a third column in `tests/phrases.txt`, such as "open Discord", then "close it"; "look up black holes on YouTube" (searches the web); and "remind me in 10 minutes".

## Still in progress (files to leave alone)
- The rows under In progress in `PLAN.md`. The new test files are separate from Codex's; only the list in `tests/run-offline.cjs` is shared.

## Decisions
- When a rule is not sure, the request goes to the AI instead of guessing a window. This can use one more AI request, but it doesn't touch the computer by mistake.

## Next step
- The rest of step 2: real chat history, short answers by default, and Groq replies shown as they are written.
