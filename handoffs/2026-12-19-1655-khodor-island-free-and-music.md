# Handoff: 2026-12-19 16:55, Khodor-Jarkas

**Starts from:** 48b1ec4 (PR 22 merged)
**Ends at:** branch `fix/island-free-and-music`, PR 23

## Done
Fixes from testing PR 22 on a real screen:
- **Free movement.** The island stays exactly where it is dropped. It only snaps when let go within 64 px of an edge (or of two edges for a corner). Rust `choose_dock` now returns `None` for "float". `float_level` decides whether a floating island's panels open down or up. The window follows the island as far as the display allows, and Rust passes the island's wanted top to `moonIslandDock(dock, along, top)`. The page moves the island the rest of the way with `--float-shift` (`shiftIsland()` in `ui/moon.js`). When opened, it moves back just enough for its panel to fit (a ResizeObserver on `#pill`). Saved as `island-floating` and `island-shift` in localStorage.
- **Horizontal movement (the default) along a side** now slides the island up and down (`move_window` takes `vertical`).
- **Grabbing.** A click on the header no longer plays the landing: `move_window` returns `still:` when the window did not move. The gaps between the icons in the open header grab too (they are most of the handle when upright).
- **Music.** On a side the island stays upright, and in a corner it stays an L, while music plays (the name shows instead of the song). It keeps its usual length (212 px). Running jobs with a Stop button stay a level card, now without the half-upright layout.
- **Icons** in the upright open header are centred on the handle as drawn (7 to 58.5 px from the edge).
- **Face** (`ui/moon-face.js`): the headphones lost the light outline (the "white lines"). With music she dances: a dip and tilt to each side on a 1.05 s beat, with squinting eyes when idle. Full animation level only.

## Tested, and how
- Offline tests pass.
- In a local copy of the page (720 × 560, a mock for the Rust calls): floating at the top and bottom layouts stays within 1 px of where it was dropped, before and after opening. Open Quick access mid-screen moves the island up so the panel fits, and the click regions follow. Left and right with a song: upright, 62 × 212. Top-left corner with a song: the L, headphones, dance running. Icons are centred within 0.25 px on both sides. A running task on the left shows a clean level card.
- The Rust (snap, float, vertical slide) is only checked by its unit tests in the GitHub build.

## Not tested, or broken
- Real dragging in the installed app, two displays, and scaling other than 100%.
- How the dance looks on screen at full speed.

## Still in progress (files to leave alone)
None from this session once PR 23 is merged.

## Decisions
- Snap distance is 64 px (was "always the nearest edge").
- The squish only plays when the island snaps to an edge or corner, not when it floats or is clicked.

## Next step
Test PR 23 in the installed app. Then app groups ("open my work stuff"), PLAN.md priority list.
