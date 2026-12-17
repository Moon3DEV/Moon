# Handoff: 16 December 2026, 20:29, Discord send button

**Starts from:** `cf29ac9` on `fix/discord-recipient-resolution`
**Ends at:** `fix/discord-recipient-resolution` (committed)

## Done
- Added localized Discord send-button detection for common UI languages.
- The helper only clicks one visible send button aligned with the verified composer, rechecks the approved recipient and exact draft immediately before the real mouse click, and keeps Enter as the fallback.
- Kept the pending composer placeholder normalization fix in the same file; it is part of the same Discord message flow.
- Checked open pull requests with the configured GitHub credential; none were open. The latest handoff listed no files in progress.

## Tested, and how
- `git diff --check` passed.
- No tests, helper build, installer build, or live Discord session were run in this session.

## Not tested, or broken
- The localized button name and geometry need confirmation in the user's Discord session.
- Whether the final message is visible in the conversation remains unverified until the updated app is built and exercised.

## Still in progress (files to leave alone)
- None.

## Decisions
- Keep send behind the existing user confirmation and exact recipient/draft checks.
- Do not retry a send when delivery cannot be verified.

## Next step
- Push this commit and build through GitHub Actions, then verify one approved Discord message in the user's Portuguese UI.
