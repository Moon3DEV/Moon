# Handoff: 2027-01-01 20:37, Codex
**Starts from:** cd852bb
**Ends at:** PR #64
## Done
Used bundled Figtree for chat. Styled emphasis, headings, lists and code in streamed and complete replies. Cleaned summary PDF formatting markers.
## Tested, and how
Reviewed display paths and diff whitespace.
## Not tested, or broken
No live WebView or PDF rendering checks. Formatting supports a subset of Markdown.
## Still in progress (files to leave alone)
PR #64 covers ui/sophia.js, ui/island.js and ui/moon-visual.css.
## Decisions
Render as text nodes and keep original conversation history.
## Next step
Review GitHub checks and compare a long document answer in the app.
