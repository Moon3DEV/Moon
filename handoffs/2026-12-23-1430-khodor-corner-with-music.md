# Handoff: 23 December 2026, 14:30, Khodor-Jarkas

**Starts from:** `5408835` on `main` (PR 33 merged)
**Ends at:** branch `fix/corner-with-music`

## Done
- In the right-hand corners the island sat 124px away from the edge of the screen whenever music played and no lyric was showing (between lines, or a song without lyrics). PR 33 missed this case. Fixed.
- While music plays, the sides and corners show the song title when there is no lyric, like the level island does, instead of going back to the name. The island keeps one size for the whole song.
- The inner corner of the L was cut off square, because the window's click region was only two straight strips. The region now follows the curve.

## Tested, and how
- The real page in a browser with a pretend song, measured by a script: all eight positions with no music, a sung line, a gap between lines, a long line, a song without lyrics, no cover, and paused. Also with the microphone on, with a running timer, after moving between positions, and after opening and closing the panel. Checked: against the edge, nothing outside or overlapping, text not cut.
- The click region compared with the drawn shape point by point: 2 of about 23,000 pixels missing in the corners, none elsewhere.
- All 33 offline test files pass.

## Not tested, or broken
- Not tried in the installed app, and only at 100% display scaling.
- No new automatic test: the layout needs a real browser, which the offline tests do not have.

## Still in progress (files to leave alone)
- See In progress in `PLAN.md`.

## Decisions
- The song title replaces the name on the sides and in the corners while music plays. The name returns when it stops or is paused.

## Next step
- Priority 5, step 3: Moon's features as tools for the AI.
