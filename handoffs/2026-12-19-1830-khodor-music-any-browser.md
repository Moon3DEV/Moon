# Handoff: 2026-12-19 18:30, Khodor-Jarkas

**Starts from:** 006bd47 (main, after PR 23)
**Ends at:** branch `feat/music-apps-and-browsers`, draft pull request

## Done
- **Browser choice.** Settings → Desktop agent has "Browser for websites and music": Opera GX (the default, as before), Chrome, Edge, Brave or Windows default. It is saved as `agent-browser` and goes with exported preferences.
- **Rust.** New `src-tauri/src/browser.rs` keeps the choice (`set_browser`). "Windows default" reads the https handler from the registry; Firefox and other browsers the helper can't drive fall back to Edge. Reading pages, the inbox, browsing and "open my browser" now use the chosen browser instead of a fixed "Opera GX".
- **Desktop helper.** It finds Chrome, Edge and Brave windows by name, picks the browser window showing the requested page (as it already did for Opera), and strips their names from tab titles.
- **Page.** Every fixed "Opera GX" in the agent, routing, playbooks, memory facts and streaming now reads `globalThis.moonBrowser.name`.
- **Spotify.** The Spotify app comes first, as before. When it isn't installed, Spotify's web player opens in the chosen browser and the task carries on there.
- **Media keys.** When one app has several players (two browser tabs), pause, next and previous go to the one that is playing instead of failing.

## Tested, and how
- `node tests/run-offline.cjs`: all pass. Every page script passes `node --check`.

## Not tested, or broken
- Not compiled locally (no Rust or .NET here); the full GitHub build checks it.
- Not tried with a real Chrome or Edge, or without the Spotify app.
- The browser-tab handoff check (`browser-context`) still works only in Opera GX. In other browsers it is skipped, so a new tab is not double-checked.

## Still in progress (files to leave alone)
- The rows under In progress in `PLAN.md`.

## Decisions
- The client agreed that `ui/agent.js` can change for better ways of finding songs.
- Apps first, then the browser chosen in Settings.

## Next step
- Try "play … on Spotify" and "play … on YouTube Music" with Chrome chosen, with and without the Spotify app.
