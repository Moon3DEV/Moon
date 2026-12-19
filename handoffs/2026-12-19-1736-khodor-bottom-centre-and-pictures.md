# Handoff: 2026-12-19 17:36, Khodor-Jarkas

**Starts from:** 006bd47 (PR 23 merged)
**Ends at:** branch `fix/bottom-centre-and-claude-images`, PR 24

## Done
- **Pictures for Claude** (`ui/island.js`, `pictureForModel`): a picked or dropped picture is now decoded and sent as a JPEG of at most 2576 px on the long edge (what current Claude models read), stepping down in size and quality until it is under 3.8 MB of base64 (the API takes 5 MB per image). Before, the file went out as-is: a phone photo was often too big (Moon's own check refused anything over about 4.5 MB), and a file whose name disagreed with its real type was rejected by the API. GIF and files with an empty type but a picture extension are accepted too. The exact error the client saw was not known, so this fixes the likely causes. Ask for the message if it still fails.
- **Centred at the bottom:** the mirrored resting island kept its 8 px of wave room at the bottom, which is the top on screen, so the content sat 8 px high. The room now moves to the top for level bottom docks.
- **Moving while hovered:** the song card (`#p-music .track-head`), the music hover card and the open page's empty space now move the island after a 4 px drag. A click still clicks, and buttons, the progress bar and lyrics don't drag. The card's text no longer gets selected.
- **Upright column:** the page name ("Now playing") is hidden there; it overflowed.
- **Corner L:** the inside corner is rounded like the outside (22 px arcs instead of a tight 10 px curve), and the name is centred in its arm.

## Tested, and how
- Offline tests pass.
- In a local copy of the page (720 × 560, a mock for the Rust calls):
  - Bottom dock with a song: the face and title sit on the drawn shape's middle line (529 against 529.25).
  - Left dock, music page: dragging the card calls `move_window`; dragging the play button doesn't. The page name is hidden.
  - Top-left and bottom-right L: drawn and centred as described.
  - A 6000 × 4000 PNG named `photo.jpg` came out as a JPEG at 2576 × 1717.

## Not tested, or broken
- A real Claude request with a picture. I have no key, and the client's exact error is unknown.
- Real dragging in the installed app.

## Still in progress (files to leave alone)
None from this session once PR 24 is merged.

## Decisions
- Pictures are always re-encoded as JPEG. Transparency becomes white.

## Next step
Have the client try a picture with Claude after updating. Then app groups ("open my work stuff").
