# Handoff: 2026-12-31 17:19, Codex

**Starts from:** `0e8668a`, latest `main` (PR 46 merged)
**Ends at:** `fix/notepad-document-control`, plan update pushed; no pull request created

## Done
- Confirmed the remaining failure comes from the native helper requiring exactly one UIA `Edit`; the user's Notepad editor was not exposed that way.
- Updated `InputControl.Type` to prefer Notepad's visible UIA `Document` surface and fall back to `Edit` when no `Document` exists.
- Updated `PLAN.md`: marked the exact-text routing from PR 46 done and recorded this Notepad control-selection fix in progress.
- Created the new branch from current `origin/main` and pushed the plan-only commit before code changes.

## Tested, and how
- `git diff --check` passed for the plan update before code changes.

## Not tested, or broken
- Did not compile the desktop helper or run tests.
- Did not test the installed app with live Notepad or accented text.
- No pull request was created because the user prefers to open and manage PR review/merge themselves.

## Still in progress (files to leave alone)
- KJ's Discord work: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Codex speech work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Khodor-Jarkas's screen-guide work: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- For a Notepad target, prefer a unique visible `Document` control; use a unique `Edit` only when there is no visible document control.
- Preserve the existing failure when the native accessibility tree exposes multiple document surfaces, rather than guessing which one to type into.
- Keep typing behind the existing `Manage windows` permission and helper flow.

## Next step
- Review and merge the pushed branch through the user's normal PR workflow. Then build through GitHub Actions and retry the same Notepad task, checking that the accented text appears exactly.
