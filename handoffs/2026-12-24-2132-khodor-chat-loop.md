# Handoff: 2026-12-24 21:32, Khodor

**Starts from:** branch `fix/playback-requests-and-emoji` (merge that one first)
**Ends at:** branch `feat/chat-loop`

## Done
- The chat loop, priority 5 step 4. Settings → AI & usage → "Check results and keep going (new)". Off by default.
- With it on, the AI gets the result of each step it asked for. It then runs what is missing, tries another way when a step failed, or answers from what it found. The code is in `ui/chat-loop.js`. `runJob` in `ui/jobs.js` returns an outcome when it is called with loop on.
- It works with every AI, because the results go back as plain text. No Rust change.
- It stops and waits whenever Moon asks the user something: a message draft, a choice, or Esc. A No to any permission question ends it. The AI is not asked for a way around it.
- A person the AI wants to message must have been named by the user in whole words. Before, "whatever" counted as naming Eve. This also applies with the loop off.

## Tested, and how
- All 37 offline tests. `tests/chat-loop.cjs` runs the real page, request code and step runner with made-up AI replies. The safety rules were broken on purpose one at a time, and the test failed each time.
- With the switch off, five questions with four kinds of AI reply gave exactly the same requests and replies as `main`.
- In a browser with a pretend AI: a two-step plan, a wrong step, the answer appearing as it is written, the switch in Settings, and Yes and No in the real permission window.

## Not tested, or broken
- A real AI. Nobody has tried it yet.
- Requests that the fixed word rules take first, such as "check example.com and say when they open", never reach the loop. That is step 7.
- Controlling an app (`interact`) still works on the whole request, not on a part the AI picks.

## Still in progress (files to leave alone)
See the table in `PLAN.md`.

## Decisions
- At most 24 AI requests for one question, and 10 with Groq, counting the ones used while controlling an app. The last one is kept for the answer.
- The same step never runs twice for one question, also when Moon could not see whether it worked. After an unseen result while controlling an app, the loop does not control any app again for that question.
- After reading a page, mail or an app, every site the user did not name needs a yes, in Trusted mode too. The question lists them all before any opens. Otherwise a page could make the AI carry private text away in an address.

## Next step
Try it with a real AI, then step 5: Groq and ChatGPT support.
