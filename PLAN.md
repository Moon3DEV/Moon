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
| Local multilingual speech candidate, transcript review and per-speaker benchmark; real-voice accuracy still pending. | Codex | `codex/speech-local-benchmark` | `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*` |
| Automatic updates inside Moon (priority 2). The installer script and the build workflow stay untouched. | Khodor-Jarkas | `feat/in-app-updates` | `src-tauri/src/updates.rs` (new), `src-tauri/src/main.rs`, `src-tauri/src/chatgpt.rs` (shares two helpers), `src-tauri/src/skills.rs` (shares one), `ui/updates.js`, the update panel in `ui/index.html`, a few lines in `ui/moon-visual.css`, `tests/updates.cjs` (new), `tests/run-offline.cjs` |

## Build storage on GitHub

The storage for build files filled up on 17 December 2026. 19 old installers were deleted and two were kept. It no longer stops a build: installers are releases now, which do not use that storage. Until GitHub recalculates the space, test logs may not be saved.

## Priorities, in order

1. ~~Smaller installer and automatic publishing~~ Done, see **Details**.
2. **Automatic updates inside Moon.** Moon finds, checks and installs new versions, and asks before restarting.
3. **Better speech**, French and English. Sophie answers in English for now.
4. **Small improvements:** lyrics that match, saving a picture with its source and license, opening and closing "my station".
5. **Let the AI understand requests itself**, in small steps. Keeps Moon's purpose and every permission check. Covers shorter answers, follow-up questions, documents and screen help.
6. **Control center:** screenshot, QR, color picker, Wi-Fi, Bluetooth, volume, command box, file drop zone.
7. **Phone**, Android first, from anywhere: files first, then the PC screen. Needs its own plan for security before any code.
8. **Smoother animations**

## Details

Checked against the code at `3c605aa` on 16 December 2026, and against `04855e8` on 17 December. Sizes are measured, except where it says estimate. Only the first one is done.

### 1. Smaller installer and automatic publishing (done)

The installer went from 391 MB to 70 MB (67.2 MB as Windows shows it). Moon takes 136 MB once installed, down from 161 MB.

How it works now:
- Every push to `main` that changes Moon is tested, built, installed on GitHub's machine, opened, and then published under **Releases**. Nobody needs to start it by hand. Changes to only `.md` files, `handoffs/` or `tests/` publish nothing.
- Nothing is published if a check fails. A newer push cancels an older build.
- The version is major.minor from `src-tauri/Cargo.toml` plus the run number, such as 0.45.92. It is set during the build and never committed. Do not change it by hand, except for a new major or minor version: then change `Cargo.toml`, `Cargo.lock`, `tauri.conf.json` and `packaging/Moon.iss` together.
- To try a branch, run **Build Windows installer** by hand on that branch. The result is a draft release called "Test build", one per branch, visible only to people with write access.
- Setup downloads WebView2 only on PCs without it, so those PCs need internet.

### 2. Automatic updates inside Moon (built, waiting for the GitHub app)

The code is in `src-tauri/src/updates.rs` and `ui/updates.js`. It stays off until the client ID below is filled in. Until then, "Check for updates" opens the download page.

**Moon3DEV does this once, in the browser:**
1. Open [this prefilled page](https://github.com/settings/apps/new?name=Moon3DEV-Moon-updates&description=Lets%20Moon%20download%20its%20own%20updates&url=https%3A%2F%2Fgithub.com%2FMoon3DEV%2FMoon&public=true&webhook_active=false&contents=read).
2. Check that **Contents** is read-only, Webhook is off and "Any account" is selected at the bottom. The repo stays private: that choice only lets other accounts use the app itself. With "Only on this account", GitHub's documentation says people who do not own it cannot sign in.
3. Tick **Enable Device Flow**. The link cannot do that. Leave "Expire user authorization tokens" on.
4. Create the app, then choose **Install App** and select only the Moon repo.
5. Share the **Client ID** (not the App ID). It is not a secret. Do not create a client secret or a private key.

Then put the client ID in `CLIENT_ID` at the top of `updates.rs`. Everyone installs that version by hand once and chooses **Connect GitHub** in Moon.

How it works:
- Checks 45 seconds after start, every four hours and from the button. Drafts are never offered.
- Downloads in the background and compares the size and SHA-256 with what GitHub reports. The file is checked again right before setup runs.
- Asks "Restart now / Later" once per version. Blocked during a task, a skill or a timer. No message over full screen apps.
- Setup does not reopen Moon after a silent install. A copy of Moon (`MoonUpdater.exe`) waits for Moon to close, runs setup, and opens Moon again even if setup failed.
- The sign-in is encrypted by Windows and never reaches the page or the download server.
- "Go back" installs the version from before the last update. That newer version is then not offered until someone presses the button.
- Files are in `%LOCALAPPDATA%\Moon\Updates`, with setup's log. Only the current and previous installers are kept.
- Portable and development copies do not update themselves.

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

- Signing in to GitHub from Moon, and renewing that sign-in after eight hours. Both need the GitHub app.
- The newest Discord fixes in real Discord: finding someone who is not in the direct message list, and the send button in other languages.
- Faster app launch: try one fast and one slow app.

### Known problems

- Since the browser playback change, "pause it" and "play the next one" use 4 AI requests instead of 1 in `tests/memory-webview.cjs` (line 28). That test only warns for now. Decide whether the extra requests are wanted, because Groq limits them, then fix the code or the test and make it block again.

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
- Only Moon3DEV and Khodor-Jarkas use Moon, so updates come from the private repo through a GitHub sign-in.
- Ask before sending or sharing anything. Trusted mode opens apps without asking, Guarded asks.
- No stored passwords. Phone screen sharing only when asked, with pairing.
- Version numbers are set by the build.

## Questions to answer

- Which AI do you use in Moon (Groq, ChatGPT, Claude or local)? Needed before speech and the AI work.
- What is the client ID of the GitHub app? See **Details**, 2. Needed to turn on automatic updates.

## Done

- White lines around the island removed (PR 1)
- Dictated Discord messages and Groq support (PR 2)
- Session handoffs (PR 3)
- Shared plan (PR 4)
- Discord send button in other languages, on `main`
- Faster check for a launched app, on `main`
- Full plan (PR 5)
- Smaller installer and automatic publishing (PR 6)
