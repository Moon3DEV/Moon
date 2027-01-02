# Handoff: 2027-01-02 10:40, Codex
**Starts from:** ce9537f
**Ends at:** PR #68
## Done
Avoid repeated single-title searches. Recover choices when Opera exposes /results without a query and the tab caption matches. Improve empty-result advice.
## Tested, and how
Full offline suite passed. Temporary mocks for Jane and Morph with missing query, mismatched query, simulated selection and optional yt-dlp with empty OCR.
## Not tested, or broken
No live Opera or actual network search. Installed 368 confirmed, actual failure cause still unconfirmed.
## Still in progress (files to leave alone)
PR #68 ui/screen-items.js
## Decisions
Require explicit selection on hidden-query recovery. Keep optional metadata settings unchanged.
## Next step
Review CI. Check actual error if Opera provides no address or titles.
