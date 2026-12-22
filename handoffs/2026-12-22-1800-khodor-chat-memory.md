# Handoff: 2026-12-22, Khodor-Jarkas

**Starts from:** bfbf40b (main, after PR 31)
**Ends at:** branch `feat/chat-memory`, draft pull request

## Done
Priority 5, step 2.
- **Real chat history.** The AI used to get only the new question, plus a few earlier lines as "untrusted data". It now gets the last questions and answers as a real conversation, so "and in 2014?", "tell me more" and "summarize it" work from the last answer. `chatHistory` in `ui/memory.js`; only the chat box asks for it (`history:true` in `ui/sophia.js`). Tasks, screen checks and Discord reading send what they did before.
- It uses the messages already kept on the PC, so Forget, Edit and Clear still apply. Messages older than 6 hours are left out. Up to 12 messages, less for Groq (4,500 characters, because its free plan allows 8,000 tokens a minute) and local models (6,500).
- The six messages before the newest six are now kept when older ones are summarized. Before, the AI could be left with only the last two or three exchanges. A message is either kept or summarized, never both, so forgetting it once is enough.
- **Short answers by default:** one to three sentences, longer when asked. The instructions also say to act only on the latest message and not to repeat earlier actions. In `src-tauri/src/safety.rs`.
- **Groq replies appear as they are written.** `Stream` in `src-tauri/src/groq.rs`. A desktop plan is still collected and checked whole before anything runs. Desktop actions and item lookups do not stream.

## Tested, and how
- `node tests/run-offline.cjs`: all pass. New `tests/chat-history.cjs` runs the real memory code and checks what is sent: order, no repeated question, size limits with emoji and Arabic, forgotten and old messages.
- New Rust tests for Groq: text, a plan whole and in pieces, a rate limit followed by a retry, a cut-off reply, hidden reasoning. They run in the GitHub build.
- Phrases: 138, of which 100 right, 27 left to the AI, 11 wrong. The 5 new ones are follow-up questions.

## Not tested, or broken
- No real AI was called. Try a Groq chat, a follow-up, and "open Notepad and calculator" in the installed app.
- With Groq, only the first 3,000 characters of a very long answer are sent back for "summarize it".
- Groq's documentation does not show whether a streamed action arrives whole or in pieces. Both are handled.

## Still in progress (files to leave alone)
- The rows under In progress in `PLAN.md`.

## Decisions
- The conversation is sent only with chat questions, to keep Groq's small allowance for tasks.

## Next step
- Priority 5, step 3: Moon's features as tools, with every permission and send check kept at the tool.
