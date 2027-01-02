# Handoff: 2027-01-02 13:35, Codex
**Starts from:** 8330c39
**Ends at:** PR #71
## Done
Stay on matching YouTube results. Require explicit browser choices for secondary metadata and off-page query-cache results. Bind offered links to the tab and expire in two minutes.
## Tested, and how
Full offline suite passed. Temporary browser mocks for hidden and present addresses, cached link, metadata selection and changed tab. Replayed screenshot OCR rows. No watch URL before selection.
## Not tested, or broken
Live Opera playback and actual cause of last misplay unverified. No installer. Temporary fixtures only due to tests reservation.
## Still in progress (files to leave alone)
PR #71 ui/screen-items.js
## Decisions
Keep direct exact visible matches and explicit aliases. Do not silently substitute off-page history or secondary search hits.
## Next step
Review CI, check visible-only playback after release.
