# Moon: shared plan

Anyone on the project can edit this file, by hand or with an AI. Pull the newest `main` first.

**How it works**
- Add new wishes under **Ideas**. An AI must not start an idea until it has been moved to **Priorities**.
- Moving an idea to **Priorities**, or changing the order, needs a yes from both Moon3DEV and Khodor-Jarkas.
- Before starting, add a line under **In progress** with your name, the branch and the files you will change. Push the branch and open a draft pull request, so the others see it.
- When it is merged, move it to **Done**.
- No passwords, API keys, prices, private messages or personal details here.

## In progress

| What | Who | Branch | Files |
|---|---|---|---|
| Nothing right now | | | |

## Priorities, in order

1. **Smaller installer and automatic publishing.** About 70 MB instead of 391 MB. Every change on `main` that passes its tests becomes a new private release.
2. **Automatic updates inside Moon.** Moon finds, checks and installs new versions, and asks before restarting.
3. **Better speech**, French and English. Sophie answers in English for now.
4. **Small improvements:** lyrics that match, saving a picture with its source and license, opening and closing "my station".
5. **Let the AI understand requests itself**, in small steps. Keeps Moon's purpose and every permission check. Covers shorter answers, follow-up questions, documents and screen help.
6. **Control center:** screenshot, QR, color picker, Wi-Fi, Bluetooth, volume, command box, file drop zone.
7. **Phone**, Android first, from anywhere: files first, then the PC screen. Needs its own plan for security before any code.
8. **Smoother animations**

## Ideas

Add new ones at the bottom: what you want, and an example of what you would say or click.

- Sophie answers in French too
- Sophie reads her answers out loud

## Decisions

- The repo stays private.
- Ask before sending or sharing anything. Trusted mode opens apps without asking, Guarded asks.
- No stored passwords. Phone screen sharing only when asked, with pairing.
- Version numbers will be set by the build once automatic publishing exists, so nobody needs to change them by hand.

## Questions to answer

- Does anyone outside the team use Moon? Needed before automatic updates inside Moon.
- Which AI do you use in Moon (Groq, ChatGPT, Claude or local)? Needed before speech and the AI work.

## Done

- White lines around the island removed (PR 1)
- Dictated Discord messages and Groq support (PR 2)
- Session handoffs (PR 3)
