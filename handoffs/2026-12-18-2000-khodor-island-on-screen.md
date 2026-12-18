# Handoff: 2026-12-18 20:00, Khodor-Jarkas

**Starts from:** 5f64d39
**Ends at:** `feat/island-stays-on-screen`, draft PR

## Done
- The island can no longer stay off screen. When a drag ends, `keep_on_screen` in `src-tauri/src/windows.rs` moves the window back inside the display's work area. This also covers the player, tool and buddy windows.
- Near the bottom of a display the island's panels open upwards. Rust picks the direction (`placement`): down when the panel fits below the island, otherwise up, otherwise whichever side has more room. The island keeps its place on screen. Rust tells the page through `window.moonIslandUp(true|false)` (via `eval`, because Moon has no event permissions). It also runs on start, after a display or scale change, and resets to down on "Center on this display" and when moving to another display.
- The page mirrors itself (`body[data-island-up]`, end of `ui/moon-island.css`). `#pill` is mirrored with `rotate: x 180deg` and each content block is turned back upright, so every shape, bridge and animation from the Living Island design is kept. `rotate` is used so existing `transform`s and `:active` scaling still apply. Quick access is put back above the page with `order`.
- Dialogs (Settings, Skills, the confirmation box and others) are in the top layer, so `mirrorDialogs()` in `ui/moon.js` mirrors each one around the window's middle line. It then shifts their blocks back into normal order, for any layout (grid, flex or plain blocks).
- The Windows click regions for the bridge are mirrored too (`syncShape`). The liquid rim follows the pointer correctly when mirrored (`ui/moon-surface.js`).
- `PLAN.md`: this row under In progress, and the "opening upwards" item un-paused.

## Tested, and how
- Rust unit tests for `placement`: opens down when it fits, up near the bottom, never leaves the screen (dragged past either edge, display shorter than the window), and a second display above the first. These run in the full build only: there is no Rust on this PC.
- Browser copy of this branch's UI with a made-up Moon, window 720 × 560, island mirrored and not mirrored: quick access, chat, Games, Settings pages, the confirmation box and Skills all read in normal order with the island at the bottom. Clicks reach the right buttons (island icons, Done). The click regions sent to Windows mirror exactly: island 500–556, bridge 476–505, panel 340–481, against 5–61, 56–85, 80–221 when not mirrored. The normal layout is unchanged. All offline tests pass.

## Not tested, or broken
- Real dragging in the installed app, the real Windows click regions when mirrored, two displays, and display scaling other than 100%.
- The island flips only after a drag ends, not while dragging.
- With movement set to Horizontal (the default), the island stays at its height, so it only opens upwards if it was already placed low. Free movement can put it anywhere.

## Still in progress (files to leave alone)
- This branch: `src-tauri/src/windows.rs`, `ui/moon.js`, the end of `ui/moon-island.css`, the pointer lines in `ui/moon-surface.js`, one line in `src-tauri/src/main.rs`.

## Decisions
- Mirroring the whole island instead of drawing a second, upward version, so the design stays in one place and future design changes flip automatically.
- The panel opens down whenever it fits, so the island at the top behaves exactly as before.

## Next step
- Try it in the real app: Settings → Island → Display → Movement: Free, drag the island near the taskbar, open each panel.
- Then app groups ("open my work stuff"), without the word "station".
