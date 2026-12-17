# Handoff: 17 December 2026, 19:00, Khodor-Jarkas

**Starts from:** `1fdd710` on `main`
**Ends at:** pull request 10, branch `feat/sophie-face`

## Done
- Sophie has her own face for listening, thinking, working, waiting for an answer, replying, a finished task, a problem and sleeping. She wears headphones while music plays, with any of them.
- Shapes, expressions, movement and timing are all in `ui/moon-face.js`.

## For the new design (pull request 11)
- Place her anywhere with `<svg><use href="#moon-face-mark"/></svg>`. Expressions and headphones come with it.
- All copies in one window share one expression. A rule such as `#pill[data-listening] #midnight-eyes` has no effect: use `#moon-face-mark[data-face=listening]`.
- Keep the calls to `sophieFace.set` in `ui/motion.js`, `ui/frames.js` and `ui/jobs.js`.
- Below 24 pixels the small details get hard to see.

## Tested, and how
- The full build on GitHub passed (run 50096141055), and so did all offline tests.
- Every expression was checked in a browser at 80, 32 and 24 pixels.

## Not tested, or broken
- The expressions have not been looked at inside the real app with real music and a real microphone.
- Pull request 9 (lyrics) fails the click-through test in the full build. Being investigated. Do not merge it yet.

## Decisions
- "Happy" only shows when a task really finished.
- The plan is updated after the merge, because pull request 11 changes the same table.

## Next step
- Fix pull request 9, then saving a picture with its source and license.
