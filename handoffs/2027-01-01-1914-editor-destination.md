# Handoff: 2027-01-01 19:14, Codex
**Starts from:** 068aea4
**Ends at:** PR 60
## Done
Resolve explicit editor writes before recent window memory. Require the Notepad++ process on launch.
## Tested, and how
Reviewed routing and window binding in source.
## Not tested, or broken
Live editor input and Windows compilation pending. Notepad++ uses the desktop agent.
## Still in progress (files to leave alone)
ui/task-router.js and desktop/Destination.cs.
## Decisions
Keep the existing Notepad Unicode writer.
## Next step
Check both editors with Discord in front.
