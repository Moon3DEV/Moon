# Handoff: 22 December 2026, 22:15, Khodor-Jarkas

**Starts from:** `9721e85` on `main` (PR 32 merged)
**Ends at:** branch `fix/lyrics-on-the-edges`

## Done
- With lyrics on, the line being sung now fits the island on the left and right sides (reading down, like the name) and in all four corners (along the edge). Before, the rules for the wide island squeezed it into the narrow one and cut it off.
- The island is up to 340px long there while a line is shown, no thicker, and does not change size from line to line. A long line gets smaller text (14px down to 9px).
- In the right-hand corners the island sat away from the edge of the screen while music played. It now stays against it.
- On the sides the face and icons were a few pixels off centre while music played. Fixed.
- In a corner the clock stays visible while lyrics show.

## Tested, and how
- The real page in a browser with a pretend song, in all eight positions: a short, a medium and a very long line (about 160 characters), a Japanese line, and no music. Measured for the medium line: the text stays inside the island, also after moving it between positions while the song plays.
- All 33 offline test files pass.

## Not tested, or broken
- Not tried in the installed app with a real player.
- No new automatic test: the layout needs a real browser, which the offline tests do not have.

## Still in progress (files to leave alone)
- See In progress in `PLAN.md`.

## Decisions
- Lyrics are shown on the sides and in the corners instead of hidden. Without a line to show, the name comes back as before.

## Next step
- Priority 5, step 3: Moon's features as tools for the AI.
