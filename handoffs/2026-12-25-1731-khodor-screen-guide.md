# Handoff: 2026-12-25 17:31, Khodor

**Starts from:** `d8b3cbc` (0.45.248)
**Ends at:** branch `feat/screen-guide`

## Done
- Sophie helps fix a problem on the screen, one step at a time (`ui/screen-guide.js`).
  - Start: "check my screen" and then "fix it", or at once: "there's an error on my screen, how do I fix it".
  - She gives one step. You do it and say "done", or what happened. She looks at the screen again, then gives the next step or says it is fixed.
  - She only gives advice. The AI gets no tools in this mode, so it cannot click or change anything.
  - Every look asks for the same permissions as "check my screen". She looks only after you answer.
  - It ends when it is fixed, after eight steps, after ten minutes without an answer, on "stop" or a reset, or when you ask for something else. A question in between keeps it.
- Since the last handoff, also merged: Moon checks for updates every hour (0.45.248).

## Tested, and how
- Offline tests on Linux, except `composer-text.cjs`, which needs Windows. New: `tests/screen-guide.cjs`, with made-up AI replies. It fails when the time limit, the step limit, the AI permission, the ending on another task or the "fixed" ending is taken out.

## Not tested, or broken
- A real AI, a real screen and the installed app. Whether the steps are good depends on the AI, and it needs one that can see pictures.
- Replies in this mode appear all at once, not while they are written, because Moon first reads whether it is a step or a fix.

## Still in progress (files to leave alone)
See the table in `PLAN.md`.

## Decisions
- Sophie doing safe steps herself, such as opening a settings page, is a separate later part. It waits until this one has been tried.

## Next step
Try it on a real error. Then decide on the second part.
