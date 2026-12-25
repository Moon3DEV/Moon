# Handoff: 2026-12-25 17:40, Khodor

**Starts from:** `b920dbc` (0.45.244)
**Ends at:** branch `fix/everyday-phrases`

## Done
- Everyday wordings now work at once, without an AI request. `usualWordings` in `ui/task-router.js` turns them into words Moon already knew, so permissions and questions are the same. To add one, add a line there and one in `tests/phrases.txt`.
  - Music and sound: "stop the music", "skip this one", "it's too loud", "volume at half", "mute", "put on some jazz", "I want to hear Daft Punk".
  - Apps and sites: "fire up Spotify", "get Discord up", "take me to GitHub", "get rid of Discord".
  - Pictures, screen and mail: "show me what Paris looks like", "what am I looking at", "do I have any new emails".
  - Notes and timers: "take a note: buy milk", "timer 5 min".
- "Send Ana a message saying hi" and "dm Ana happy birthday" prepare a Discord draft. It still waits for a yes. "Dm Ana on Instagram …" does not.
- "Play devil's advocate", "open question: …", "press release for …" and "find the typo in this: …" go to the AI, not to a window.
- "Close it" closes the app the last request opened, for five minutes. For a website or a browser Moon still asks, because other tabs could close too.

## Tested, and how
- All offline tests on Linux, except `composer-text.cjs`, which needs Windows. New: `tests/close-recent.cjs`, and 15 lines in `tests/phrases.txt`, mostly wordings that must not be caught.
- `tests/ai-tools.cjs` uses other wordings now, because the old ones no longer reach the AI.

## Not tested, or broken
- The installed app, real music, real Discord and a real screen.
- "Unmute" does not bring the old volume back. "Mute" sets the volume to 0, as the AI did before.
- Still left to the AI: "tell Ana I'm late" and "let Ana know …", because plain "tell" is ordinary chat, and "show me a video about it".
- `phrases.txt` still counts "open discord >> close it" as wrong, because that test opens nothing. `close-recent.cjs` covers it.

## Still in progress (files to leave alone)
See the table in `PLAN.md`.

## Decisions
- "Tell Ana that …" goes to the AI like "tell Ana …". Before, Moon asked which app to use.

## Next step
Screen help: read an error and help fix it (priority 5, step 6).
