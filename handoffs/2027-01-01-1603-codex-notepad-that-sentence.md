# Handoff: 2027-01-01 16:03, Codex

**Starts from:** 78b32e9, after PR 54 merged
**Ends at:** `fix/notepad-write-that-sentence`, PR 55 draft

## Done
- Keep `that` as instruction wording only when it prefixes a clear subject pronoun in an unquoted Notepad line, such as “that I need…”. The task then routes straight to the local Notepad workflow.
- Preserve quoted text starting with “that I…”. Keep the existing guard for ambiguous wording such as “write that down”.

## Tested, and how
- Temporary Node harness checked the direct request, compound request after YouTube, quoted text and ambiguous wording.
- `node tests/task-router.cjs` passed.
- `node tests/run-offline.cjs` passed, including 160 phrase routes with no new wrong result.

## Not tested, or broken
- No live Notepad interaction or full Windows build for this branch yet. The user's installed build showed the request fall through to ChatGPT. The attempted task stopped at the first step, so it never tested Notepad writing.

## Still in progress (files to leave alone)
- PR 55 changes only `ui/task-router.js`. Keep shared `tests/*`, `ui/requests.js`, `ui/jobs.js` and app styling files untouched because other work is active in those areas.

## Decisions
- Strip `that` only for an unquoted phrase followed by a subject pronoun. Keep the requested text's spelling and punctuation.

## Next step
- Run Windows CI and produce a branch test build. Mark PR 55 ready for review after validation.
