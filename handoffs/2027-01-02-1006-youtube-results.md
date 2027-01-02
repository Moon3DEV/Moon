# Handoff: 2027-01-02 10:06, Codex
**Starts from:** 036213d
**Ends at:** PR #67
## Done
Use literal titles for OCR, accept compact matching titles with supporting metadata and inspect matching results before searching again.
## Tested, and how
Offline suite passed. Reran screen-items and temporary mock after tab suffix cleanup. Two 14px Morph (Slowed) titles with Portuguese metadata and a Mix between them, empty accessibility and /results without query. Both play morph and play the video called Morph (slowed) offered two channels without navigation. Choosing second targeted y=808 within 801-815.
## Not tested, or broken
No live Opera or actual OCR capture. Temporary fixture only, tests directory reserved.
## Still in progress (files to leave alone)
PR #67 ui/screen-items.js.
## Decisions
OCR-only picks require confirmation. Tab title never authorizes a click.
## Next step
Review CI and verify duplicate titles in Opera after release.
