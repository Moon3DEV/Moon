# Handoff: 2027-01-02 15:38, Codex
**Starts from:** 20e4f5d
**Ends at:** PR #72
## Done
Rank visible titles before the inventory cutoff and before secondary search. Account for artist and requested version, keep close choices, reject missing artist or version before playback.
## Tested, and how
Full offline suite passed. Temporary title fixtures on home and results for Jane by The Long Faces, Morph, Slowed, Ultra Slowed and artist disambiguation. Missing versions did not click. Replayed screenshot OCR.
## Not tested, or broken
No live Opera playback or local installer. Main run 380 failed player WebView truncation assertion, last release 377 does not include PR 71. No changes to player or tests.
## Still in progress (files to leave alone)
PR #72 ui/screen-items.js
## Decisions
Keep exact visible auto-play, confirmation for uncertain matches and OCR, and secondary search confirmation.
## Next step
Check CI including player WebView on main before testing the release.
