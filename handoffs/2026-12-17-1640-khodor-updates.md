# Handoff: 17 December 2026, 16:40, Khodor-Jarkas

**Starts from:** `17cdae1` on `main`
**Ends at:** pull request 7, branch `feat/in-app-updates`

## Done
- Automatic updates inside Moon: GitHub sign-in with a code, background download, checksum, "Restart now / Later", and going back one version. See **Details**, 2 in `PLAN.md`.
- The GitHub app exists and its client ID is in `updates.rs`.
- Recorded that only Moon3DEV and Khodor-Jarkas use Moon.

## Tested, and how
- All offline tests, with a new `tests/updates.cjs`, and seven new Rust tests.
- On GitHub's Windows machine, with a temporary branch that is deleted again: an installed build called 0.45.1 found the published 0.45.96, downloaded it, asked, installed it and opened again. Going back a version worked too. An installer with a wrong checksum was not run, and Moon opened again.
- That check used the build's own GitHub token in place of a sign-in.
- The real GitHub sign-in, from a separate script with a collaborator account: it signed in, saw the app installed on Moon3DEV, opened the newest release, and renewed the sign-in.
- The full build with the client ID passed: 0.45.104.
- The settings panel and the question were looked at in a browser with made-up data.

## Not tested, or broken
- Pressing **Connect GitHub** inside Moon itself, and an automatic update on a real PC.

## Still in progress (files to leave alone)
- `src-tauri/src/updates.rs` and `ui/updates.js` until the first automatic update has worked on both PCs.

## Decisions
- `packaging/Moon.iss` and the build workflow were not changed.
- A running timer blocks the restart, because Moon does not save timers.

## Next step
- After the merge, both people install the new release by hand once, then choose **Connect GitHub** under Control panel → Island → Moon updates.
- The next release after that should arrive by itself. Check that it does.
