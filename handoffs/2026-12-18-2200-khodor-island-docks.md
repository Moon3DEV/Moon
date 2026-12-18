# Handoff: 2026-12-18 22:00, Khodor-Jarkas

**Starts from:** 1e520ac (PR 21 merged)
**Ends at:** `feat/island-docks-to-edges`, draft PR 22

## Done
- **Docking.** When a move ends, the island docks to the nearest edge, or to a corner when it is within 48 px of two edges. This happens in `choose_dock` and `dock_window` in `src-tauri/src/windows.rs`, both pure and unit-tested.
  - The window always stays fully on its display, so it never spills onto a second monitor. The page moves the island inside the window instead.
  - Rust calls `window.moonIslandDock(dock, along)`, where `along` is the island's centre along its edge, in page pixels.
  - The page sets `body[data-dock]`, plus `data-island-up` (bottom edge and bottom corners), `data-island-side` (left and right) and `data-island-corner`.
  - `settle_island(island, dock)` re-docks after start-up and after a display or scale change. `move_window` takes the island's box `[left, top, right, bottom]`.
  - "Center on this display" and moving to another display go back to the top.
  - The dock is kept in `localStorage` under `island-dock`.
- **Top and bottom.** The island slides along the edge into the corners (`--dock-x` in the `left:` rule at the end of `ui/moon-island.css`). The bottom still uses PR 21's mirror.
- **Left and right.** The island stands upright when resting and when open (`--upright: 1`):
  - The face sits at the top, with the name and clock reading down the side.
  - When open, the icons run down the side and the bridge goes sideways into the panel.
  - `ui/moon-surface.js` draws the level shape turned (`turned()`), and `syncShape` in `ui/moon.js` turns the click regions to match.
  - Toasts, the song card, previews and running jobs stay level, shown as a card beside the edge.
  - Dialogs such as Settings keep their usual layout and sit beside the edge, level with the island (`placeDialogs()`).
- **Corners.** When resting, the island is an L (`--corner-l: 1`, drawn by `bent()`): the face in the corner, the name along the edge and the clock down the side. When open, it becomes the level island in that corner, with the panel opening down or up.
- **Squish.** After a move the island squashes against its dock and springs back, and the face follows (`squish()` in `ui/moon.js`).
  - The island only ever shrinks, so it never leaves its click region. The face moves within it.
  - Reduced animation halves the squish and Off skips it. The face's expressions and headphones are untouched, because only its `<svg>` element is scaled, never the symbol.
- **Centring.** On the sides, the page sits in the middle of the drawn panel (`--side-page`), and the island, its icons and the page share one middle line. The open side panel only needs to fit the icons (300px minimum). When resting, the face, name and clock are centred on the drawn shape.
- **Light mode.** The Settings dropdown rows (Moon updates, Display and the rest) stay plain rows with dividers, as in Midnight. The light fill for buttons had pushed their text against its edge and the arrow into the scrollbar. The fix is at the end of `ui/moon-visual.css`.

## Tested, and how
- Rust unit tests: nearest edge, the four corners (and dragging past one), window placement at both ends of each edge, 150 % scale, a second display above the first, and dock names. They run in the full build.
- A browser copy of this branch's UI with a made-up Moon, window 720 × 560:
  - Each dock: top along its length and into both corners, bottom, left and right, resting and open (chat and Quick access), Settings on the right, and the L in the top-left and bottom-right corners.
  - The click regions sent to Windows match the drawn shapes for the upright island, its sideways bridge and the L.
  - The squish runs in every dock.
- All offline tests pass.

## Not tested, or broken
- Real dragging in the installed app, two displays, and scaling other than 100 %.
- The squish was only checked as running in a background tab, so its look still needs a real check.
- In a corner, the open island is level, not an L. An open L (icons split across both arms, panel in the bend) is a possible next step.

## Still in progress (files to leave alone)
- This branch: `src-tauri/src/windows.rs`, `ui/moon.js`, `ui/moon-surface.js`, the end of `ui/moon-island.css`.

## Decisions
- The window never hangs off the display. The island moves inside it instead, which is safer with monitors at different scales.
- Upright and L shapes reuse the one liquid-surface drawing, turned or bent, so design changes carry over.
- The Movement setting is unchanged, because its control is in `ui/index.html` and `ui/conversation.js`, which are claimed by the speech work. Both Horizontal and Free movement dock when the button is released, and Horizontal can now pass the screen edge while moving so it can reach a corner.

## Next step
- Try it in the real app: drag the island to each edge and corner.
- Then app groups ("open my work stuff").
