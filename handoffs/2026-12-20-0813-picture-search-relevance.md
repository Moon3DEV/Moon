# Handoff: 2026-12-20 08:13 UTC, Codex

**Starts from:** `912e7ce` (`fix/picture-preview-cropping`)
**Ends at:** branch `fix/picture-preview-cropping`

## Done
- Added a Commons title-focused search first, with the existing broad-text query as fallback when no relevant title/category matches are found.
- Tightened ranking so requested subject words need to appear in the file title or categories; image descriptions add a small ranking boost but cannot make an otherwise unrelated file qualify.
- Added common singular/plural matching and the existing katana/sword relation; added sakura/cherry blossom word equivalence.
- Kept low-relevance candidates out of the gallery instead of filling the carousel with weak keyword hits.
- Updated `PLAN.md` to reflect the expanded picture-search work.

## Tested, and how
- `node --check ui/pictures.js` passed.
- `git diff --check` passed.

## Not tested, or broken
- No automated tests or live Commons request were run.
- The search was not tried in Moon.
- No installer was built.

## Still in progress (files to leave alone)
- This branch changes `ui/pictures.js`, `PLAN.md`, and this handoff. It also contains the earlier preview-cropping commit `912e7ce`.
- No pull request was created or changed; Moon3DEV will handle PR review and merge.

## Decisions
- Use Commons' title-search operator first, then fall back to its broad search only if title/category evidence is insufficient. Search operators are documented in [Commons Help:Searching](https://commons.wikimedia.org/wiki/Help:Searching).
- Do not add a cloud image-search provider, API key, or model call.

## Next step
- Run the requested review checks and try a few real subjects in Moon. Open or update the PR when ready; the user handles marking it ready and merging it.
