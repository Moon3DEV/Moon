# Handoff: 2027-01-02 17:17, Codex

**Starts from:** 2b2cc8c
**Ends at:** PR #74

## Done
Allowed strong saved and metadata matches to use the verified watch route. Avoided a repeat search for multiple visible matches and skipped the final 950 ms wait after two empty reads at the correct results URL.

## Tested, and how
node tests/run-offline.cjs passed. Temporary before/after resolver fixtures reproduced unnecessary prompts for saved Jane, a metadata match and same-channel duplicate uploads. Different channels still prompted. On-page restrictions blocked background navigation. Replayed local Morph OCR and a changed-title rejection.

## Not tested, or broken
No live browser or Windows playback test. Mock backup waits were 1410 ms to prompt before and 880 ms including simulated verification after.

## Still in progress (files to leave alone)
PR #74 ui/screen-items.js

## Decisions
Keep ambiguous options and low-confidence OCR gated. Only follow canonical watch IDs for background playback.

## Next step
Review CI. Add the temporary cases to the permanent suite once tests are available.
