# Handoff: 2026-12-24 21:22, Khodor

**Starts from:** 080e3f0 (main, 0.45.235)
**Ends at:** branch `fix/playback-requests-and-emoji`

## Done
- "Pause it", "resume it" and "play the next one" need no AI when Moon could not confirm the video it started, or when the user started it. Before, each used 2 AI requests. Moon now controls what the player in that window reports itself, and only when the player gives a title and it is the website window Moon used last. The change is in `follow` in `ui/screen-items.js`.
- Discord messages with only emoji or punctuation, such as "???", are no longer mistaken for an empty message box. The check is now in its own file, `desktop/ComposerText.cs`. The draft must still match the approved text exactly before anything is sent.
- `tests/memory-webview.cjs` stops a release again. It failed because its pretend player never moved, so Moon rightly did not accept that a video was playing. It expects 0 AI requests now instead of 1, because Moon picks a visible video itself.

## Tested, and how
- All 36 offline tests. The new cases were seen to fail with each new rule removed.
- `tests/composer-text.cjs` compiles and runs the real C# check with the compiler in Windows.
- Both stages of `tests/memory-webview.cjs` in a browser with a pretend backend, and on GitHub in the build of this branch.

## Not tested, or broken
- An emoji in real Discord. If Discord reports it as something other than what was typed, Moon refuses to send it, as before.
- "Pause it" with a real video the user started.

## Still in progress (files to leave alone)
See the table in `PLAN.md`.

## Decisions
- No change to `ui/agent.js`, which is claimed by another branch.

## Next step
Priority 5, step 4: the new chat loop behind a switch, on its own branch.
