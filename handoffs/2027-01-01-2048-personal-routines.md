# Handoff: 2027-01-01 20:48, Codex
**Starts from:** 18ee314
**Ends at:** PR #65
## Done
Confirmed personal fact edits, local recall, response preferences, Discord recipient corrections and named routines. Manage routines in Memory Center under facts or through chat.
## Tested, and how
Read the routing, draft, memory and job paths. Checked the diff for whitespace problems.
## Not tested, or broken
No live desktop, provider or local automated checks. Routines stay local and are excluded from memory exports. Music resumes an existing session.
## Still in progress (files to leave alone)
PR #65 covers ui/memory-center.js, ui/memory.js and ui/task-router.js.
## Decisions
Save routine wording and validate steps on launch. Limit to eight steps. Resolve Discord aliases only for recipient lookup. Keep task permissions and send approval.
## Next step
Review CI and check persistence across restart, alias draft selection without sending, and a short routine.
