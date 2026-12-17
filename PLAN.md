# Moon: shared plan

Anyone on the project can edit this file, by hand or with an AI. Pull the newest `main` first.

**How it works**
- Add new wishes under **Ideas**. An AI must not start an idea until it has been moved to **Priorities**.
- Moving an idea to **Priorities**, or changing the order, needs a yes from both Moon3DEV and Khodor-Jarkas.
- Before starting, add a line under **In progress** with your name, the branch and the files you will change. Push the branch and open a draft pull request, so the others see it.
- When it is merged, move it to **Done**.
- This is the only plan. Details for each priority are under **Details**: read them before starting one.
- No passwords, API keys, private messages or personal details here.

## In progress

| What | Who | Branch | Files |
|---|---|---|---|
| Discord: finding the right person, smaller send confirmation. Offline tests pass, not tried in real Discord, no pull request yet. | Moon3DEV | `fix/discord-recipient-match-and-compact-confirmation` | `ui/agent.js`, `ui/dictation.js`, `ui/moon.css` |
| Priority 1: smaller installer and automatic publishing | Khodor-Jarkas | `feat/small-installer-auto-publish` | `packaging/`, `.github/workflows/`, `voice/prepare.ps1`, `ui/updates.js`, the update panel in `ui/index.html` |

## Urgent: GitHub's build storage is full

Since 17 December 2026, new installers cannot be saved. The app itself builds. Both builds of `04855e8` stopped with "Artifact storage quota has been hit".

- 21 old installers take 8.16 GB. Each is about 391 MB and is kept for 90 days.
- Now: Moon3DEV deletes the old installers on the Actions page and keeps the newest (`7200397`, run 49905708403). GitHub recalculates the space every 6 to 12 hours, so builds may not work right away.
- For good: priority 1. Releases do not use this storage, and installers get about five times smaller.

## Priorities, in order

1. **Smaller installer and automatic publishing.** About 70 MB instead of 391 MB. Every change on `main` that passes its tests becomes a new private release.
2. **Automatic updates inside Moon.** Moon finds, checks and installs new versions, and asks before restarting.
3. **Better speech**, French and English. Sophie answers in English for now.
4. **Small improvements:** lyrics that match, saving a picture with its source and license, opening and closing "my station".
5. **Let the AI understand requests itself**, in small steps. Keeps Moon's purpose and every permission check. Covers shorter answers, follow-up questions, documents and screen help.
6. **Control center:** screenshot, QR, color picker, Wi-Fi, Bluetooth, volume, command box, file drop zone.
7. **Phone**, Android first, from anywhere: files first, then the PC screen. Needs its own plan for security before any code.
8. **Smoother animations**

## Details

Checked against the code at `3c605aa` on 16 December 2026, and against `04855e8` on 17 December. Sizes are measured, except where it says estimate. Nothing here is started.

### 1. Smaller installer and automatic publishing

Today the installer is 391 MB and Moon takes 168 MB once installed.

| Part | Now | After | Trade-off |
|---|---|---|---|
| Microsoft WebView2 installer | 295 MB | 2 MB | Setup needs internet, only on PCs without WebView2. Windows 11 includes it. |
| Moon's own files, compressed | 164 MB | 71 MB | Setup may take a little longer |
| Debug data in `libstdc++-6.dll` | 26.6 MB | about 2 MB | None expected. Retest voice. |

Estimate: an installer of about 70 MB, and about 140 MB once installed.

Installer:
- `packaging/Moon.iss`: `Compression=lzma2/max`, `SolidCompression=yes`, remove `nocompression`.
- `.github/workflows/build-windows.yml`: use Microsoft's small WebView2 installer (fwlink 2124703). The download step rejects files under 100 MB, so change that check but keep the Microsoft signature check.
- If WebView2 cannot be installed, the setup message must say that internet is needed.
- `voice/prepare.ps1`: strip the debug data from `libstdc++-6.dll`.
- Not worth shrinking: `yt-dlp.exe` (barely compresses), `Moon.exe` (already stripped), the interface files (3 MB).

Publishing:
- Each push to `main` that changes the app runs the tests, the full build, then makes a private release. Documentation-only changes publish nothing.
- The version is set during the build from the run number and never committed. A robot commit on `main` would clash with people's work. The first release must be higher than 0.44.17.
- Run the 21 Rust tests, which never run on GitHub today. WebView tests fail without blocking (seen at 0.44.17, and again on `04855e8`): fix them or set them aside, then make the others block. Nothing is published if a check fails.
- A newer push cancels an older build, but never one that is publishing.
- Publish installers as releases only, not also as build files. Keep test logs for 3 days, and never let a failed log upload stop the build (it does today).
- Always the full installer. A separate small update file would save little and could mix versions.
- "Check for updates" (`ui/updates.js`) opens the latest release instead of the Actions page.
- Cost: about 6 minutes a build. There were 25 pushes in 7 days, which should fit GitHub's free allowance. Check after the first week.

Test: PCs with and without WebView2, installing over 0.44.17, voice, music search.

### 2. Automatic updates inside Moon

- "Connect GitHub" once with a code in the browser: a GitHub App with read-only access to this repo. The sign-in is stored encrypted by Windows, like the ChatGPT sign-in. No key is built into Moon.
- Check at start, every few hours and from the button. Download in the background, check the size and SHA-256 that GitHub reports, then ask "Restart now / Later". Never during a task.
- Silent setup does not reopen Moon (`skipifsilent`), so the updater must.
- Keep the previous installer, so a bad update can be undone.
- Moon3DEV does once: create the GitHub App, install it on this repo only, and install the first version with the updater by hand.
- Check first: can other team members sign in through a private GitHub App?
- GitHub access also shows the source code. If people outside the team use Moon, they need another way to update.

### 3. Better speech

Today the built-in voice model is English only. Sending voice to an online service while the mic is on is approved. The service is not chosen yet.

| | Groq `whisper-large-v3-turbo` | ElevenLabs Scribe v3 Live |
|---|---|---|
| Price | $0.04 an hour, at least 10 seconds billed per phrase | $0.22 an hour, silence is billed |
| French and English in one sentence | Not confirmed, test it | Supported, but not in their SDKs yet |
| Keeps audio | Not by default, except some logs for up to 30 days | Yes, by default |

1. Test Groq with real French, English and mixed sentences. If mixed sentences fail, use ElevenLabs.
2. Check the Groq account's own limits page. One Groq page shows 100 requests a day, which would mean about 100 phrases.
3. The PC still detects when a phrase ends (`voice/English.cs`). Only that phrase is sent, by Moon itself, so the key never reaches the helper. The voice model on the PC stays as fallback.
4. Optional, and off until chosen. Change the microphone message (`ui/sophia.js`) and the README, which say audio stays on the PC.

Limit: Moon's instant commands are English word rules. French talk can go to the AI, but many French commands will only work after priority 5.

### 4. Small improvements, one pull request each

- Lyrics (`ui/music-view.js`): clean the song title, search more widely, add a timing offset. Likely cause: it searches with the raw video title and needs the length within 2 seconds.
- "Download it" (`ui/pictures.js`): save a picture in a new folder, with its source and license in a text file.
- "Open / close my station": saved groups of apps, sites and folders. Closing lets apps ask to save work.

### 5. Let the AI understand requests itself

The safety parts are good and stay. Fixed word rules decide most requests before the AI sees them, the AI gets little history, and it never sees the results of its actions.

1. A phrase test set, to measure before and after
2. Quick wins: real chat history, short answers by default, "summarize it", no guessed targets, Groq replies shown as they are written
3. Moon's features as tools, with every permission and send check kept at the tool. Instant commands stay.
4. A new chat loop, behind a switch
5. Groq and ChatGPT support
6. Screen help: read an error and help fix it
7. Remove the old rules

Also here: "show me a video about it", freer wording such as "Message [name]: I'm late", follow-up questions about a file, PDFs with Groq (read their text on the PC), Blender shortcuts from a checked list. Retest "open YouTube and play X" and Netflix "my latest series", which already exist.

Limit: one question can use several AI requests. One Groq page shows 100 a day for `qwen3.8-27b`.

### 6. Control center

Notes and a timer exist already. The rest is new.

### 7. Phone

Needs a phone app or web page, and a service between phone and PC. Decide cost, encryption and pairing first.

### Not tested yet

- The newest Discord fixes in real Discord: finding someone who is not in the direct message list, and the send button in other languages.
- Faster app launch: try one fast and one slow app.

### Known problem

- Discord messages with only emoji or punctuation, such as "👍" or "???", cannot be sent since `fe88f65`. `ComposerTextKey` in `desktop/AgentInput.cs` keeps only letters and digits, so Moon thinks the message box is empty and stops. Nothing wrong is sent. Found by reading the code, not tried in Discord. Fix: treat the box as empty only when it has no visible characters or shows a known placeholder.

### Paused, on hold or later

- Paused: buttons always visible, and the panel opening upwards near the bottom of the screen
- On hold: sending Discord messages with no AI at all
- Later: Moon's browser is fixed to Opera GX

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
- Shared plan (PR 4)
- Discord send button in other languages, on `main`
- Faster check for a launched app, on `main`
