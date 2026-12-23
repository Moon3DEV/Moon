# Handoff: 2026-12-23 18:45, Khodor-Jarkas

**Starts from:** a1fa6a7 (main, after PR 34)
**Ends at:** branch `fix/corner-outline`, PR 35

## Done
- Screen corners: the outline no longer looks dashed. The window's cut-out was trimming its soft edge.
- Right-hand corners: the island no longer jumps away from the edge while it gets shorter after a song ends.
- Hovering follows the edge: upright on the left or right, level at the top or bottom. In a corner it follows the arm being pointed at. This covers the icons, the song card and the listening card (`hoverStands` in `ui/island.js`, `data-standing` in `ui/moon-island.css`).
- With the mic on in a corner or on a side, its level sits in the sound bars' place.
- Reminders and finished timers now show by default, and also in the chat. Before, both alert types were off unless turned on in Settings, so a due reminder was removed without a word.
- Priority 5, step 3: the AI can use Moon's own tools through the one tool it already had (`desktop_job`). New operations: `timer`, `note`, `reminder`, `message`, `game`, and the volume under `media`. This adds no AI requests.
- Where the checks are: `plannedSteps` / `plannedStep` in `ui/intent.js` check the whole plan before anything runs. `runJob` in `ui/jobs.js` asks for permission as before. `plannedMessage` in `ui/memory.js` only makes a draft, for a name the user has said.
- "Remind me ..." in wording Moon does not know now goes to the AI instead of answering with an example. Not while a PDF is attached or the screen is being watched, because the AI has no tools then.

## Tested, and how
- All 35 offline test files pass. New: `tests/hover-edge.cjs` checks the hover rule in all eight positions, and `tests/ai-tools.cjs` runs the real page and step runner with a made-up AI reply. I broke seven of Moon's checks on purpose, one at a time, and the test failed each time.
- Phrases: 103 of 140 right, 27 left to the AI, 10 wrong (100, 27 and 11 of 138 before). The rise comes from two added phrases and one changed expected answer, not from old phrases that now work.
- Corners: every position in the page preview, with and without music, with the mic on and with a timer, at five display scales. No outline pixels lost.
- Hover cards: all three in every position in the page preview. A real mouse pointer on both arms of the bottom-left corner.

## Not tested, or broken
- No real reply from Groq, Claude or ChatGPT has used the new tools yet. Try "timer 5 min", "take a note: buy milk", "volume at half" and "remind me in 10 minutes to call mom".
- The corner and hover changes have not been seen in the installed app.
- `desktopPlanOperations` in `ui/agent.js` does not list the new operations, because that file is claimed. It only matters when a reply is damaged: Moon then asks the AI again instead of repairing it. Add `timer`, `note`, `reminder`, `message` and `game` there once the Discord branch is merged.

## Still in progress (files to leave alone)
- Moon3DEV: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`
- Codex: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`

## Decisions
- Looking at the screen is not a tool yet. In Trusted mode it would happen without asking, so it belongs to step 6.
- A message must be the last step of a plan, and only one at a time, so "yes" can only mean that message.

## Next step
Priority 5, step 4: the new chat loop, behind a switch.
