# Handoff: 16 December 2026, 21:33, Discord comma labels

**Starts from:** `da03d6d`
**Ends at:** committed on `fix/discord-recipient-match-and-compact-confirmation`

## Done
- Split comma-delimited Discord UI Automation labels so a display name can match separately from the account identifier or status.
- Kept separately identified accounts distinct, so a shared display name remains ambiguous and cannot be auto-selected.

## Tested, and how
- Reviewed the supplied CI failure: `tests/dictation.cjs:108` expected two Maya matches but received zero because the comma-delimited labels were not separated.
- `git diff --check` passed before committing.

## Not tested, or broken
- The offline test suite was not rerun locally.
- Live Discord labels and sending have not been tested; no message was sent.
- No build or installer was produced.

## Still in progress (files to leave alone)
- Leave `PLAN.md` and `AGENTS.md` alone while the shared-plan PR is active; add the plan entry when that overlap is clear.

## Decisions
- A name that matches multiple accounts stays blocked for a user choice.
- The user has already published this branch; this change still needs to be pushed and the workflow rerun.

## Next step
- Push this commit, rerun `node tests/run-offline.cjs`, and then check the Discord recipient behavior in the user’s session.
