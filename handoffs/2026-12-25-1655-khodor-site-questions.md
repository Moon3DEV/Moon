# Handoff: 2026-12-25 16:55, Khodor

**Starts from:** `a2eaf73` (0.45.242)
**Ends at:** branch `fix/site-questions-reach-the-loop`

## Done
- "Check example.com and say when they open" and similar requests reach the chat loop when it is on. The AI reads the page and answers. This covers check, open, visit, read, go to, look at and "check if example.com is down".
- With the loop off, these requests work in the browser chosen in Settings. Before, they went to whichever window was in front, or to an app called "example.com and tell me the opening hours".
- The rule is `asksAboutSite` in `ui/task-router.js`. `ui/jobs.js` uses it too, because its own rules took "open" and "go to" a second time.

## Tested, and how
- All offline tests on Linux, except `composer-text.cjs`, which needs Windows. Seven wordings run through the real page and chat loop with made-up AI replies. The test fails when either change is taken out.
- Five new lines in `tests/phrases.txt`, all right.

## Not tested, or broken
- A real AI, a real page and the installed app.
- With the loop off, whether the step-by-step agent finds the answer on the page.
- Sites named without an address, such as "check the Nike site and tell me", are not covered.

## Still in progress (files to leave alone)
See the table in `PLAN.md`.

## Decisions
- A request that also clicks, buys, logs in or messages someone keeps its old route. So do file names, mail addresses, and sites with their own steps such as YouTube.

## Next step
Try the loop with a real AI. Then step 5 or more of step 7: both people decide.
