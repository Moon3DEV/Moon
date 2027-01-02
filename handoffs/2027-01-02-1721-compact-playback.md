# Handoff: 2027-01-02 17:21, Codex

**Starts from:** 4b13255
**Ends at:** PR #74

## Done
Compact playback confirmations and matching numbered lists in chat. Two-line result titles and stale-click protection. Faster clock sampling and one extra lightweight sample on unchanged position.

## Tested, and how
node tests/run-offline.cjs passed. Temporary mocks compared scheduled fast-path waits (420 to 320 ms), simulated a stalled first clock sample, and checked compact replies, muted audio warnings, stale selections and unrelated lists.

## Not tested, or broken
No live Opera playback, visual WebView review or installer build. Timings exclude system and browser costs.

## Still in progress (files to leave alone)
PR #74 ui/screen-items.js, ui/media-choices.js, ui/sophia.js and ui/moon-island.css.

## Decisions
Keep full verification text in memory and preserve warnings in chat.

## Next step
Review CI and check long titles on Windows.
