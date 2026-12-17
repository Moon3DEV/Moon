# Handoff: 17 December 2026, 16:40, Khodor-Jarkas

**Starts from:** `17cdae1` on `main`
**Ends at:** pull request 7, branch `feat/in-app-updates`

## Done
- Automatic updates inside Moon: GitHub sign-in with a code, background download, checksum, "Restart now / Later", and going back one version. See **Details**, 2 in `PLAN.md`.
- It stays off while `CLIENT_ID` in `src-tauri/src/updates.rs` is empty, so merging it changes nothing for now.
- Recorded that only Moon3DEV and Khodor-Jarkas use Moon.

## Tested, and how
- All offline tests, with a new `tests/updates.cjs`, and seven new Rust tests.
- On GitHub's Windows machine, with a temporary branch that is deleted again: an installed build called 0.45.1 found the published 0.45.96, downloaded it, asked, installed it and opened again. Going back a version worked too. An installer with a wrong checksum was not run, and Moon opened again.
- That check used the build's own GitHub token in place of a sign-in.
- The settings panel and the question were looked at in a browser with made-up data.

## Not tested, or broken
- The real sign-in and its renewal, because the GitHub app does not exist yet.
- Whether a collaborator can sign in. GitHub's documentation says this needs "Any account".

## Still in progress (files to leave alone)
- `src-tauri/src/updates.rs` and `ui/updates.js` until the client ID is in and the sign-in is tested.

## Decisions
- `packaging/Moon.iss` and the build workflow were not changed.
- A running timer blocks the restart, because Moon does not save timers.

## Next step
- Moon3DEV creates the GitHub app with the steps in `PLAN.md` and shares the client ID.
