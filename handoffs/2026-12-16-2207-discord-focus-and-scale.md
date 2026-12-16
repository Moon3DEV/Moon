# Handoff: 16 December 2026, 22:07, Discord focus and scale

**Starts from:** `2d9ee8e`
**Ends at:** committed on `fix/discord-recipient-match-and-compact-confirmation`

## Done
- Prevented recipient text from being typed into an open Discord message composer; Sophie now opens the quick switcher first and accepts recipient typing only in its focused search field.
- Recognized localized quick-switcher labels and message-composer labels, including the Portuguese composer label shown in the user's screenshot.
- Added an explicit user confirmation before opening one unique close-name match. Multiple close matches still require an exact choice; no message is sent by this prompt.
- Reduced the send confirmation card from 360 px to 280 px and tightened its padding and controls.

## Tested, and how
- Reviewed the supplied screenshots and traced the failure to the quick-switcher path treating a localized message composer as a search field.
- `git diff --check` passed.
- No tests were run in this change.

## Not tested, or broken
- The updated flow and compact confirmation have not been viewed in the running app.
- Live Discord search and message sending have not been tested; no message was sent.
- No build or installer was produced.

## Still in progress (files to leave alone)
- Leave `PLAN.md` and `AGENTS.md` alone while the shared-plan PR is active; add the plan entry when that overlap is clear.

## Decisions
- A one-character close match can open only after the user approves the exact visible account name.
- Recipient text must not be typed until the quick-switcher search field is focused.

## Next step
- Push this commit, run the GitHub offline tests, build the installer when they pass, then try the recipient flow and inspect the new confirmation size.
