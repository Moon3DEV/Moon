# Handoff: 2027-01-01 20:12, Codex
**Starts from:** 94d8394
**Ends at:** PR #63
## Done
Batch summaries with cached reading notes, page ranges, source language default and document overview questions. Route the pointer question when detached. Zoom inside the gallery.
## Tested, and how
Reviewed routing, native turn sizes and diff whitespace.
## Not tested, or broken
No live provider, PDF export or WebView validation. Scans require selectable text. Limit of 32 source batches per selection.
## Still in progress (files to leave alone)
PR #63 covers ui/sophia.js, ui/task-router.js and ui/pictures.js.
## Decisions
Use existing consent and sequential model calls. Keep targeted questions on local retrieval.
## Next step
Review CI and check a 25-page French PDF, pointer question and gallery navigation.
