# Handoff: 2026-12-20 08:05 UTC, Codex

**Starts from:** `9a6f030` (`origin/main`, PR 28 merged)
**Ends at:** branch `fix/picture-preview-cropping`

## Done
- Changed picture previews to keep their natural aspect ratio, with maximum width and height constraints and `object-fit: contain`, so the frame cannot stretch/crop the image.
- Reduced the preview frame height so the picture and its controls fit more reliably inside the chat transcript's height limit.
- Scroll the gallery's bottom into view after it is added, reducing the chance that the result appears cut off in the transcript.
- Updated `PLAN.md` with the follow-up branch and recorded the gallery work from PR 28 as done.

## Tested, and how
- `node --check ui/pictures.js` passed.
- `git diff --check` passed.

## Not tested, or broken
- No automated tests or live Moon UI test were run.
- No installer was built.

## Still in progress (files to leave alone)
- This branch changes `ui/pictures.js`, `ui/moon-frames.css`, `PLAN.md`, and this handoff. It starts from the merged `origin/main` commit `9a6f030`.
- No pull request was created or changed; Moon3DEV will handle PR review and merge.

## Decisions
- Preserve the one-image gallery, fade transition, Save and Source & license controls, and existing confirmation flow from PR 28.
- Restrict the fix to preview proportions and transcript scrolling.

## Next step
- Run the branch checks and inspect the preview in Moon. Open a PR when ready; the user handles marking it ready and merging it.
