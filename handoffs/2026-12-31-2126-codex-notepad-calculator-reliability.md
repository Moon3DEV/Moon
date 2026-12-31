# Handoff: 2026-12-31 21:26, Codex

**Starts from:** `6b50e68`, plan entry on `fix/notepad-calculator-reliability`
**Ends at:** branch pushed at `72b0a2a`; GitHub workflow #298 passed; no pull request created

## Done
- The calculator now interprets `30x30` and `30 x 30` as multiplication, and selects the calculation path instead of graphing. Variable expressions such as `y=2x+1` still use the graph path.
- Requests such as `calculate 30x30` route to the local calculator even when the existing arithmetic parser rejects the letter `x`.
- Opening Notepad uses the existing blank document if one is active. If the active document has text, Sophie opens a new document and confirms that the visible document is blank before reporting success.
- Notepad typing checks the document first and returns immediately when the requested exact text is already present. The existing Unicode entry path stays in place.
- Updated `PLAN.md` with the GitHub validation result.

## Tested, and how
- Targeted Node assertions: `30x30`, `30 x 30`, and `30×30` each return `900`; a graph expression remains a graph; the local task route recognizes the multiplication request.
- `node tests/run-offline.cjs` passed, including the update tests and 160 request phrases.
- `desktop/build.ps1` compiled `MoonDesktop.exe`; its `--test-window-resolution` check passed.
- GitHub Actions workflow #298 passed the offline suite, Rust tests, voice staging and desktop-helper compile, WebView integration tests, installer packaging, install and launch. It uploaded draft Test build `0.45.298`: https://github.com/Moon3DEV/Moon/releases/tag/untagged-3d735b3271f51d6f87a2
- The official latest release remained `v0.45.295`.
- `git diff --check` passed.

## Not tested, or broken
- The new blank-page behavior and exact-text skip were not exercised in a live Notepad window. GitHub installed and launched Moon but did not run this user-specific interaction.
- No official release was published.

## Still in progress (files to leave alone)
- KJ's Discord work: `ui/agent.js`, `ui/dictation.js`, `ui/moon.css`.
- Codex speech work: `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*`.
- Khodor-Jarkas's screen-guide work: `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*`.

## Decisions
- Keep graph-variable `x` when it is not between numeric multiplication operands.
- Open a new Notepad document only when the active document is nonempty; verify the new blank document before moving on.
- Leave pull-request creation, review and merge to the user.

## Next step
- Install the draft Test build and try the compound request with an old nonempty Notepad document open. Confirm it writes the accented French phrase into a new blank document and calculates `30x30` as `900` without delaying the following task.
