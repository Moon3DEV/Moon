# Handoff: 2026-12-17 20:05, Codex

**Starts from:** `feb03c5` (`origin/main`)
**Ends at:** branch `fix/compact-capsule-click`, pull request #15

## Done

- Confirmed main run #144 passed offline tests but failed the WebView integration gate before packaging.
- Traced the 100% capsule click failure to `#compact` being a button: the guard used `closest('button')` and rejected the capsule itself.
- Updated click and drag guards to ignore only a nested control distinct from the draggable button.
- Did not change Sophie's update tool. The failed run uploaded no diagnostic artifacts because the GitHub Actions storage quota was full.

## Tested, and how

- Read the Actions log for run #144 and inspected `ui/moon.js`, the WebView test assertion and the workflow wrapper.
- `git diff --check` passed.

## Not tested, or broken

- Did not run tests locally or manually dispatch a workflow.
- GitHub Actions should run the offline suite on the pushed branch. The WebView integration step runs in the main build workflow.
- No installer was built locally.

## Still in progress (files to leave alone)

- PR #15 is a draft on `fix/compact-capsule-click`.
- `ui/agent.js`, `ui/dictation.js`, and `ui/moon.css` remain reserved for the Discord branch.
- `ui/conversation.js`, `ui/index.html`, `voice/*`, and `tests/*` remain reserved for the speech branch.

## Decisions

- Allow clicks and drag gestures on the compact pill button itself. Ignore only separate nested controls.

## Next step

- Check the GitHub Actions result for PR #15. After review and merge, confirm the main WebView and installer workflow passes. No installer was built locally.
