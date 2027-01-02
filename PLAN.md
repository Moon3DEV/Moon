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
| Direct song lookup (offline tested, PR #75) | Codex | feat/direct-song-lookup | ui/screen-items.js, ui/agent.js |
| Direct YouTube offer proof (offline tested, PR #76) | Codex | fix/youtube-offer-playback-proof | ui/screen-items.js, tests/screen-items.cjs |
| YouTube playback speed and compact choices (offline tested, PR #74) | Codex | fix/youtube-recording-ties | ui/screen-items.js, ui/media-choices.js, ui/sophia.js, ui/moon-island.css |
| YouTube result tile recovery (offline tested, PR #67) | Codex | fix/youtube-result-tiles | ui/screen-items.js |
| YouTube empty reader (offline tested, PR #68) | Codex | fix/youtube-empty-reader | ui/screen-items.js |
| Visible music first (offline tested, PR #69) | Codex | fix/visible-music-first | ui/screen-items.js |
| Native YouTube result recovery (offline tested, PR #70) | Codex | fix/youtube-native-results | ui/screen-items.js |
| Visible playback and fallback confirmation (offline tested, PR #71) | Codex | fix/selected-playback | ui/screen-items.js |
| Visible title ranking (offline tested, PR #72) | Codex | fix/rank-visible-titles | ui/screen-items.js |
| Detached player layout (PR #72, local scales passed) | Codex | fix/rank-visible-titles | ui/player.css |
| Automatic best song selection and faster YouTube lookups (offline tested, PR #73) | Codex | feat/auto-play-best-match | ui/screen-items.js, desktop/ScreenItems.cs |
| Personal facts, corrections and editable routines (offline checks passed, PR #65) | Codex | feat/personal-routines | ui/memory-center.js, ui/memory.js, ui/task-router.js |
| Chat typography (implemented, PR #64) | Codex | polish/chat-typography | ui/sophia.js, ui/island.js, ui/moon-visual.css |
| Faster YouTube, task routing and speech handling (offline tested, PR #66) | Codex | perf/youtube-voice | ui/screen-items.js, ui/task-router.js, ui/memory.js, voice/English.cs |
| Document coverage and gallery follow-ups (implemented, PR #63) | Codex | fix/document-coverage | ui/sophia.js, ui/task-router.js, ui/pictures.js |
| PR 61 document chat, page lookup and summary PDF export implemented, live review pending | Codex | feat/document-chat | ui/island.js, ui/sophia.js, src-tauri/src/pdf.rs, src-tauri/src/main.rs |
| PR 60 preserves existing Notepad targeting for plain typing and handles exact writes separately, live check pending | Codex | fix/editor-destination | ui/task-router.js, desktop/Destination.cs |
| Screen follow-ups, gallery memory and faster lookups (implemented, PR #62 in review) | Codex | feat/context-followups | ui/task-router.js (review routes only), ui/memory.js, ui/pictures.js |
| Discord: finding the right person, smaller send confirmation. Offline tests pass, not tried in real Discord, no pull request yet. | Moon3DEV | `fix/discord-recipient-match-and-compact-confirmation` | `ui/agent.js`, `ui/dictation.js`, `ui/moon.css` |
| Local multilingual speech candidate, transcript review and per-speaker benchmark; real-voice accuracy still pending. | Codex | `codex/speech-local-benchmark` | `ui/conversation.js`, `ui/index.html`, `voice/*`, `tests/*` |
| Priority 5, step 6, first part: Sophie helps fix an error on the screen one step at a time. She gives advice only and never clicks. Not tried with a real AI. | Khodor-Jarkas | `feat/screen-guide` | `ui/screen-guide.js`, `ui/requests.js`, `ui/jobs.js`, `ui/index.html`, `tests/*` |
| Timer completion alert: fullscreen bypass and longer display are implemented in draft PR 58. Live fullscreen test pending. | Codex | fix/timer-finish-attention | ui/alerts.js, ui/moon.js |
| Desktop text verification is implemented in draft PR 59, stacked on PR 58. Offline tests and GitHub Windows build pass; live text-field test pending. | Codex | fix/desktop-text-verification | desktop/InputControl.cs |

## Build storage on GitHub

The storage for build files filled up on 17 December 2026. 19 old installers were deleted and two were kept. It no longer stops a build: installers are releases now, which do not use that storage. Until GitHub recalculates the space, test logs may not be saved.

## Priorities, in order

1. ~~Smaller installer and automatic publishing~~ Done, see **Details**.
2. ~~Automatic updates inside Moon~~ Done, see **Details**.
3. **Better speech**, French and English. Sophie answers in English for now.
4. **Small improvements:** ~~lyrics that match~~ (done), ~~saving a picture with its source and license~~ (done), ~~opening and closing app groups~~ (done).
5. **Let the AI understand requests itself**, in small steps. Keeps Moon's purpose and every permission check. Covers shorter answers, follow-up questions, documents and screen help.
6. **Control center:** screenshot, QR, color picker, Wi-Fi, Bluetooth, volume, command box, file drop zone.
7. **Phone**, Android first, from anywhere: files first, then the PC screen. Needs its own plan for security before any code.
8. **Smoother animations**

## Details

Checked against the code at `3c605aa` on 16 December 2026, and against `04855e8` on 17 December. Sizes are measured, except where it says estimate. The first two are done.

### 1. Smaller installer and automatic publishing (done)

The installer went from 391 MB to 70 MB (67.2 MB as Windows shows it). Moon takes 136 MB once installed, down from 161 MB.

How it works now:
- Every push to `main` that changes Moon is tested, built, installed on GitHub's machine, opened, and then published under **Releases**. Nobody needs to start it by hand. Changes to only `.md` files, `handoffs/` or `tests/` publish nothing.
- Nothing is published if a check fails. A newer push cancels an older build.
- The version is major.minor from `src-tauri/Cargo.toml` plus the run number, such as 0.45.92. It is set during the build and never committed. Do not change it by hand, except for a new major or minor version: then change `Cargo.toml`, `Cargo.lock`, `tauri.conf.json` and `packaging/Moon.iss` together.
- To try a branch, run **Build Windows installer** by hand on that branch. The result is a draft release called "Test build", one per branch, visible only to people with write access.
- Setup downloads WebView2 only on PCs without it, so those PCs need internet.

### 2. Automatic updates inside Moon (done)

The code is in `src-tauri/src/updates.rs` and `ui/updates.js`. Everyone installs the first version with it by hand once, then chooses **Connect GitHub** under Control panel → Island → Moon updates.

The sign-in uses the GitHub app [Moon3DEV-Moon-updates](https://github.com/apps/moon3dev-moon-updates). Khodor-Jarkas owns it and can transfer it to Moon3DEV. It must be installed on the Moon repo by Moon3DEV, with read-only access. "Any account" has to stay selected, or collaborators cannot sign in. Device Flow has to stay on. Moon needs no client secret or private key, so do not create one.

How it works:
- Checks 45 seconds after start, every hour and from the button. Drafts are never offered.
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

1. **First test the free model that is already in Moon.** Parakeet v3 runs on the PC, is optional (`voice/install-parakeet.ps1`) and lists French and English. Try real French, English and mixed sentences from both people. If it is good enough, no online service is needed.
2. If it is not, test Groq with the same sentences. If mixed sentences fail there too, use ElevenLabs.
3. If Groq is used, check the Groq account's own limits page. One Groq page shows 100 requests a day, which would mean about 100 phrases.
4. With an online service, the PC still detects when a phrase ends (`voice/English.cs`). Only that phrase is sent, by Moon itself, so the key never reaches the helper. The voice model on the PC stays as fallback.
5. An online service is optional, and off until chosen. Change the microphone message (`ui/sophia.js`) and the README, which say audio stays on the PC.

Limit: Moon's instant commands are English word rules. French talk can go to the AI, but many French commands will only work after priority 5.

### 4. Small improvements, one pull request each

- ~~Lyrics~~ Done: cleans the title, checks song and artist, has timing buttons, and stays visible while the mic is on.
- ~~"Download it"~~ Done: Save under each picture, or "download it" in chat. Saves in `Pictures\Moon\<topic>` with a text file for the source and license.
- ~~"Open / close my work stuff"~~ Done, with any name: saved groups of apps, sites and folders. Closing lets apps ask to save work.

### 5. Let the AI understand requests itself

The safety parts are good and stay. Fixed word rules decide most requests before the AI sees them, the AI gets little history, and it never sees the results of its actions.

1. ~~A phrase test set, to measure before and after~~ Done: `tests/phrases.txt`. Add a line for every phrase that goes wrong, and run `node tests/phrases.cjs --all`. On 25 December: 155 of 160 right, 4 left to the AI, 1 wrong. On 22 December it was 96 of 133 right, 26 left to the AI, 11 wrong.
2. ~~Quick wins: real chat history, short answers by default, "summarize it", no guessed targets, Groq replies shown as they are written~~ Done. The phrases still wrong have a third column in `tests/phrases.txt`.
3. ~~Moon's features as tools, with every permission and send check kept at the tool. Instant commands stay~~ Built, not tried with a real AI reply yet. The AI can use the timer, notes, reminders, volume, games and Discord drafts (never sent without a yes). Not included: looking at the screen (step 6), web search (only works with Claude), PC checks, and closing app groups. It still does not see the results of its actions (step 4).
4. ~~A new chat loop, behind a switch~~ Built, off by default, not tried with a real AI yet. Settings → AI & usage → "Check results and keep going". The AI sees what each step did, goes on, tries another way or answers. At most 24 AI requests for one question, 10 with Groq. It only helps requests that reach the AI. Questions about a named website address do, the fixed word rules still take many others first (step 7).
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

- Sophie's face and the Midnight Flow V2 design with real music and a real microphone.
- The new lyrics inside Moon with real playback. The matching was tried with 20 real titles.
- The newest Discord fixes in real Discord: finding someone who is not in the direct message list, and the send button in other languages.
- Discord messages with only emoji or punctuation in real Discord. If Discord reports an emoji as something other than what was typed, Moon still refuses to send it.
- The chat loop with a real AI: a question about a web page, a step that fails, and a request with two parts.
- Faster app launch: try one fast and one slow app.

### Known problems

None open from the last list. Phrases that still go wrong are in `tests/phrases.txt`.

### Paused, on hold or later

- Paused: buttons always visible. (The panel opening upwards near the bottom of the screen was un-paused on 18 December, see In progress.)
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

## Done

- White lines around the island removed (PR 1)
- Dictated Discord messages and Groq support (PR 2)
- Session handoffs (PR 3)
- Shared plan (PR 4)
- Discord send button in other languages, on `main`
- Faster check for a launched app, on `main`
- Full plan (PR 5)
- Smaller installer and automatic publishing (PR 6)
- Automatic updates inside Moon (PR 7). One PC updated itself from 0.45.104 to 0.45.106 on 17 December 2026.
- Plan update (PR 8)
- Lyrics that match, timing buttons, and lyrics while the mic is on (PR 9)
- Sophie's face: expressions, and headphones while music plays (PR 10)
- Midnight Flow V2 design (PR 11)
- Reference UI implemented and compared with five boards (PR 12)
- Player controls, microphone layout, long lyrics, local PDF chat context and unused Rust import fixed (PR 13)
- Lyrics measurement now works in the offline test VM (PR 14)
- Compact island clicks open chat while drag-to-move remains available (PR 15)
- Lyrics, 20 MB files, music controls, shortcuts, liquid motion and white moon eyes (PR 16)
- Music preview sizing, hover and Lyrics controls (PR 17)
- Living Island V4 design (PR 18)
- Save a picture with its source and license (PR 19)
- Route picture and texture searches to the Wikimedia gallery before generic web research (PR 27)
- Rank picture results and show one large image at a time with an “Another one” transition (PR 28)
- Light mode: readable Settings (PR 20)
- Island stays on screen and opens upwards near the bottom (PR 21)
- Island docks to any edge or corner, upright on the sides, an L in corners (PR 22)
- Island floats where it is dropped; upright and corner shapes with music; Sophie dances (PR 23)
- Island centred at the bottom, song card moves it, rounded corner L, text no longer drags; pictures Claude accepts (PR 24)
- Music and websites in any browser chosen in Settings; Spotify app first, web player otherwise (PR 25)
- Microphone keybind in Settings → Controls (PR 26)
- Picture search: relevance, previews not cropped, each result scrolled into view (PR 29)
- App groups: open, close or save a named set of apps, websites and folders (PR 30)
- Phrase test set, and questions no longer control the front window (PR 31)
- Understanding requests, step 2: real chat history, short answers, Groq replies shown as they are written (PR 32)
- Lyrics fit the island on the sides and in the corners (PR 33)
- Corners with music: stays against the edge between lyric lines, one size for the whole song (PR 34)
- Corner outline, hover cards that follow the edge, and Moon's timer, notes, reminders and volume as tools for the AI (PR 35)
- Pause and skip without the AI, and Discord messages with only emoji or punctuation (PR 36)
- Chat loop: the AI sees what its steps did and goes on, behind a switch (PR 37)
- Questions about a named website reach the chat loop, or the browser when it is off (PR 38)
- Bare website addresses use verified browser navigation (PR 42)
- Timer requests keep chat visible and leave the Timer panel available (PR 43)
- Compound app requests reach the planner and stop safely after repeated invalid targets (PR 40)
- Per-app task goals and truthful action completion guard (PR 41)
- Timer-first compound tasks use Moon's timer and direct Notepad/YouTube steps (PR 45)
- Timer-first Notepad text is passed literally to the native text helper (PR 46)
- “Write that I…” Notepad requests route locally (PR 55; Windows run 320 passed, release 0.45.322 published; live Notepad interaction not verified)
- Notepad opens a blank page, skips exact text already present, and calculates `30x30` as 900 (PR 50; live Notepad interaction pending)
- Notepad's Document editor is visible to the task inspector and exposed as a typeable field (PR 51; live task interaction pending)
- Foreground recovery for Notepad (PR 52). Writing and page verification still need work.
- Fast Notepad writing with blank tabs and exact readback (PR 54; Windows run 317)
- Notepad helper C# condition-selection compile error fixed and validated by Windows workflow (PR 48)
- Retry a transient title change during the same foreground window's screen read (PR 44)
- Everyday wordings such as "skip this one" and "fire up Spotify" work without the AI (branch `fix/everyday-phrases`)
- Moon checks for updates every hour instead of every four (branch `improve/hourly-update-check`)
