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
- [Windows run 320](https://github.com/Moon3DEV/Moon/actions/runs/53155926157) passed the Tauri build, Rust tests, desktop helper compilation, WebView integration, installer packaging, installation and startup. GitHub uploaded the verified draft test installer 0.45.320.
- PR 55 is marked ready for review and includes the validation summary.

## Not tested, or broken
- No live Notepad interaction using this updated build. The user's installed build showed the request fall through to ChatGPT. The attempted task stopped at the first step, so it never tested Notepad writing.

## Still in progress (files to leave alone)
- PR 55 changes only `ui/task-router.js`. Keep shared `tests/*`, `ui/requests.js`, `ui/jobs.js` and app styling files untouched because other work is active in those areas.

## Decisions
- Strip `that` only for an unquoted phrase followed by a subject pronoun. Keep the requested text's spelling and punctuation.

## Next step
- Test the draft installer on the requested sentence. Merge PR 55 after review if it writes the line and continues normally.
