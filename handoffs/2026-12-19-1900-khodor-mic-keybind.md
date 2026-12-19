# Handoff: 2026-12-19 19:00, Khodor-Jarkas

**Starts from:** 006bd47 (main, after PR 23)
**Ends at:** branch `feat/mic-mute-keybind`, draft pull request

## Done
- Settings has a new **Controls** section, before Voice and screen: "Mute or unmute microphone".
- Click the button, then press one key (F8) or a combination (Ctrl + Shift + M). Esc cancels, Backspace or Delete clears it. It is saved as `mic-keybind` and goes with exported preferences.
- `src-tauri/src/hotkeys.rs` registers it as a Windows hotkey on its own thread, so it works while another app is in front. When pressed, the page clicks the mic button, the same as clicking it yourself.
- If another app already owns the combination, Settings says so and keeps the old one.
- No new crates: one windows-sys feature (`Win32_System_Threading`).

## Tested, and how
- `node tests/run-offline.cjs`: all pass.
- Local page mock: a combination, a single key, a taken combination, cancel and clear all behave as described, and the keybind presses the mic button once. The section appears as its own "Controls" group.

## Not tested, or broken
- Not compiled locally; the full GitHub build checks it.
- Not tried in the installed app with another program in front.
- Win + key combinations may be taken by Windows itself; Settings then shows the "another app" message.

## Still in progress (files to leave alone)
- The rows under In progress in `PLAN.md`.

## Decisions
- The keybind toggles the mic button, so it starts and stops listening exactly as a click does. `ui/conversation.js` (Codex) is untouched.

## Next step
- Set a keybind in the installed app and press it while another app is focused.
