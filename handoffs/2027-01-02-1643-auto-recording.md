# Handoff: 2027-01-02 16:43, Codex
**Starts from:** ae9de02
**Ends at:** PR #73
## Done
Prefer a clear visible recording, including Topic or VEVO for equivalent titles. Require supporting metadata and a fresh OCR and geometry check for automatic page-title clicks. Use a narrow first loading poll and prioritize title evidence before individual crops.
## Tested, and how
Full offline suite passed. Replayed Windows OCR lines from supplied screenshot, simulated click landed on lower Topic title. Temporary mocks for changed title (stopped), equally credited titles (choice), Jane, Morph versions and Carmilla. No secondary search or remote inventory on screenshot replay.
## Not tested, or broken
No live Opera playback or end-to-end speed measurement. No installer. Temporary fixtures only due to tests reservation.
## Still in progress (files to leave alone)
PR #73 ui/screen-items.js
## Decisions
Keep hidden-address, off-page, weak evidence and tie confirmations, long-item safeguards and progress checks.
## Next step
Review CI and check real timing on Windows after release.
