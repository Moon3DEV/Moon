# Handoff: 2026-12-18 19:00, Khodor-Jarkas

**Starts from:** 5f64d39
**Ends at:** `fix/light-mode-panels`, draft PR

## Done
- Light mode (Moonlight) Settings: headings, "Installed version", the € usage figure and other panel text were drawn in Midnight's white on a white panel. `#pill > #settings[open]` sets its own dark `--panel-*` colours, and Moonlight only replaced them on `#pill`. A new rule at the end of the Moonlight block in `ui/moon-visual.css` replaces them on Settings itself.
- "Cursor and click trail" and "Opt-in alerts" kept fixed dark backgrounds from `ui/moon.css` in light mode. They now use the light raised colour.
- Disabled buttons in Settings, such as Check for updates while downloading, are less faded in light mode (62% instead of 45%).
- One light scrollbar tint in light mode replaces the dark tints set in several files.
- `PLAN.md`: picture saving marked done (PR 19), PR 18 and 19 added to Done, this work under In progress.

## Tested, and how
- In a browser copy of this branch's UI with a made-up Moon, light mode on: measured text contrast for every visible text in all Settings sections, the chat and the Music, Calculator, Timer, Notes and Calendar panels. Before the fix, about 20 texts were below the usual contrast for reading. After it, none are. Dark mode measured the same as before.
- `tests/appearance.cjs` checks the new Settings override. It fails without the fix and passes with it.

## Not tested, or broken
- The real app window, the detached tool windows and the player window in light mode.

## Still in progress (files to leave alone)
- This branch adds rules only at the end of `ui/moon-visual.css` and a check in `tests/appearance.cjs`.

## Decisions
- Fixed it in light-mode rules only, so Midnight looks exactly as before.

## Next step
- Keep the island and its panels on screen: open upwards near the bottom of the screen. The user asked for it on 18 December, which un-pauses that item.
- Then "Open / close my station".
