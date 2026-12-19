# Handoff: 2026-12-19 20:10 UTC, Codex

**Starts from:** `29ab93c` (`improve/picture-gallery-presentation`)
**Ends at:** pushed branch `improve/picture-gallery-presentation`

## Done
- Ranked Wikimedia picture results using requested words from file titles, image descriptions, and categories; added a sword hint for katana searches so a person whose name contains “Katana” is not a strong result.
- Increased the candidate pool to 20 files, added API error handling, and show a useful retry message if Commons search is busy.
- Replaced the strip of result cards with one larger contained preview, a full wrapped title, Save and Source & license controls, a result count, and an “Another one” button with a short fade.
- The active image follows the displayed choice, so “save/download it” still points to the image shown. Existing confirmation and source/license handling remain in use.
- Updated the existing picture test’s fixture and expectations to reflect relevant results and the single-preview gallery.
- Left `ui/moon.css` alone because another in-progress task lists it; the gallery overrides the older rules in the later-loaded `ui/moon-frames.css`.
- Updated `PLAN.md` with the current files.

## Tested, and how
- `node --check ui/pictures.js` passed.
- `git diff --check` passed.

## Not tested, or broken
- The offline test suite was not run, per the session instruction not to run tests without a request.
- The gallery was not opened in Moon and the live Wikimedia results were not checked in the app.
- No installer was built.

## Still in progress (files to leave alone)
- This branch changes `ui/pictures.js`, `ui/moon-frames.css`, `tests/pictures.cjs`, `PLAN.md`, and this handoff. The original `main` worktree remains untouched.
- No pull request was created or changed; Moon3DEV will handle PR review and merge.

## Decisions
- Keep searches and downloads on the existing Wikimedia Commons flow. No Claude web search, cloud OCR, API key, or new service was added.
- Keep the existing picture save confirmation, Wikimedia-only save validation, and source/license record.

## Next step
- Open a pull request from `improve/picture-gallery-presentation` when ready, review its CI results, then try the gallery in Moon after merging.
