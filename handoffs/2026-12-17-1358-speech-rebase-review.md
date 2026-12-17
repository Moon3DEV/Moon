# Handoff: 17 December 2026, 13:58, speech rebase review

**Starts from:** `78b2ce5` on `origin/main`
**Ends at:** local commit on `codex/speech-local-benchmark` (not pushed)

## Done
- Fetched and reviewed the latest `origin/main`, including the current `AGENTS.md`, `PLAN.md`, and newest handoff after PR 6.
- Rebased the two existing speech commits onto current `main`; the branch now retains the automatic release and smaller-installer changes from PR 6.
- Added the speech candidate to `PLAN.md` as in progress, with real-voice accuracy marked pending.
- Checked Kj’s Discord worktree. It is clean with one unpushed alias commit (`548e272`) touching `ui/conversation.js`. Merge-tree checks for both speech-vs-main and speech-vs-Kj completed without conflicts. Did not edit or commit on Kj’s branch.
- Left `AGENTS.md` unchanged; it was read and followed.

## Tested, and how
- `git merge-tree --write-tree origin/main HEAD` reported no conflicts before rebasing.
- `git merge-tree --write-tree HEAD 548e272` reported no conflicts between the speech changes and Kj’s current commit.
- `git diff --check` passed for the `PLAN.md` change.
- Earlier checks on this speech work passed: request-flow and speech-benchmark tests, local helper compilation, and the desktop helper’s Parakeet load smoke check. The smoke check used silence and does not measure recognition accuracy.

## Not tested, or broken
- No live voice recordings or multi-speaker accuracy results are available.
- The installer previously built at `0.44.17-speech-local` is based on the old pre-PR-6 source and is 391 MB. It is ignored by Git and was not committed. It is not a current-main installer.
- No fresh installer was built after rebasing onto current main, and no push was made.

## Still in progress (files to leave alone)
- Keep Kj’s `fix/discord-recipient-match-and-compact-confirmation` branch and worktree untouched; his `ui/conversation.js` alias change can merge cleanly with the speech changes.
- Speech recognition remains in progress until tested with natural commands. Do not claim cross-speaker accuracy improvement yet.

## Decisions
- Keep the candidate speech model optional and local; recordings are only for measuring quality, not required to install or use Sophie.
- Preserve the current main version and smaller-installer workflow; do not restore the old 0.44.17 packaging settings.
- Keep the speech branch local until the user evaluates it and decides whether it is ready to push.

## Next step
- If the user still wants a fresh installer, build it from this rebased branch using the current main packaging flow, then report that real-voice accuracy is still unmeasured. Keep the existing ignored 0.44.17 installer untouched.
