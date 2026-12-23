# Handoff: 2026-12-23 18:45, Khodor-Jarkas

**Starts from:** a1fa6a7 (main, after PR 34)
**Ends at:** branch `fix/corner-outline`, PR 35

## Done
- Screen corners: the outline no longer looks dashed. The window's cut-out was trimming its soft edge.
- Right-hand corners: the island no longer jumps away from the edge while it gets shorter after a song ends.
- Priority 5, step 3: the AI can use Moon's own tools through the one tool it already had (`desktop_job`). New operations: `timer`, `note`, `reminder`, `message`, `game`, and the volume under `media`. This adds no AI requests.
- Where the checks are: `plannedSteps` / `plannedStep` in `ui/intent.js` check the whole plan before anything runs. `runJob` in `ui/jobs.js` asks for permission as before. `plannedMessage` in `ui/memory.js` only makes a draft, for a name the user has said.
- "Remind me ..." in wording Moon does not know now goes to the AI instead of answering with an example.

## Tested, and how
- All 34 offline test files pass. New: `tests/ai-tools.cjs` runs the real page and step runner with a made-up AI reply. Seven checks were broken on purpose, and the test caught each one.
- Phrases: 103 of 140 right, 27 left to the AI, 10 wrong (100, 27 and 11 of 138 before).
- Corners: every position in the page preview, with and without music, at five display scales. No outline pixels lost.

## Not tested, or broken
- No real reply from Groq, Claude or ChatGPT has used the new tools yet. Try "timer 5 min", "take a note: buy milk", "volume at half" and "remind me in 10 minutes to call mom".
- The corner fixes have not been seen in the installed app.
- `desktopPlanOperations` in `ui/agent.js` does not list the new operations, because that file is claimed. It only matters when a reply is damaged: Moon then asks the AI again instead of repairing it. Add `timer`, `note`, `reminder`, `message` and `game` there once the Discord branch is merged.

## Still in progress (files to leave alone)
- Moon3DEV: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`
- Codex: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`

## Decisions
- Looking at the screen is not a tool yet. In Trusted mode it would happen without asking, so it belongs to step 6.
- A message must be the last step of a plan, and only one at a time, so "yes" can only mean that message.

## Next step
Priority 5, step 4: the new chat loop, behind a switch.
