# Handoff: 2026-12-19 14:47 UTC, Codex

**Starts from:** `48b1ec4` (`origin/main`)
**Ends at:** local branch `fix/picture-search-routing` (not pushed)

## Done
- Traced the “Select a Claude API model with web search” response to request routing: generic `find me ...` research ran before Sophie’s built-in picture search.
- Added direct routing for picture, photo, image and texture requests to the existing Wikimedia gallery. Texture requests include “texture” in the query.
- Added follow-up parsing for phrases such as “I like the second one. Can you download it on my PC?”
- Kept the existing Open apps permission, save confirmation, Wikimedia-only download checks, source/license note and destination behavior.
- Added a local-only row to `PLAN.md`.

## Tested, and how
- No tests were run. Reviewed the routing and save paths in the source.

## Not tested, or broken
- Not tried in the installed app or against a live picture-search request.
- No changes were pushed, as requested.

## Still in progress (files to leave alone)
- The local branch changes `ui/task-router.js`, `ui/pictures.js`, `PLAN.md` and this handoff. The original `main` checkout is untouched.

## Decisions
- Picture searches use the existing Wikimedia gallery, not Claude web search. Saving still requires the existing permission and confirmation flow.
- Keep this work local until the user decides whether to push it.

## Next step
- Review and try the local branch in Moon. If it handles the example request correctly, decide whether to push it.
