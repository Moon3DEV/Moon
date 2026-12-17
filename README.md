# Moon for Windows

Hover over the clock to write. Music, timers, calculator, notes and chess share one island. Say or type a tool name, or “start a five minute timer”. Drag horizontally by default. Settings → Island also offers free movement and recentering on the current monitor.

Enable Microphone under Permissions, select a Windows input in Island settings, and click the mic once. When compatible Parakeet and sherpa-onnx files are installed locally with Capri, Moon uses them to transcribe completed phrases. The bundled Vosk engine supplies live partials and a fallback. Microphone audio stays local. It pauses while handling a phrase. Sophia answers in text. Click the mic, press Escape, or say “stop listening” to end the session. Island settings include the assistant name, a remembered preference and the recording device.

## Controls in 0.14

Try “can you put my Netflix show in pause”, “open your calculator”, “what is 12 times 3” (digits work for any number), “describe my screen”, or “click Save in Notepad”. Screen questions use the primary display and the configured Claude vision model. Named button actions use Windows accessibility and need Manage windows. Netflix pause targets a single matching Windows media session. Continue Watching uses the existing browser sign-in and accessible profile and title links. “Can you join my anime” searches Roblox for the experience and offers choices when necessary. Dated reminders are under Island in the control panel.

A request such as “open my web browser, go on Roblox, then enter the game” runs as an ordered job. The island shows the current step while the browser is in front. If an experience name is missing, reply with its name or place ID to continue. Stop job cancels remaining steps.

## Conversation, pictures and math in 0.15

Routine acknowledgments are brief. Ask for an explanation when you want more detail. Try “show me pictures of Saturn” for Wikimedia Commons thumbnails. Select a picture to open its source and license. “Graph y equals x squared” opens the offline graphing calculator. Use powers, percentages, constants, square roots and trigonometric functions (radians).

Named experiences can be introduced in a sentence. “There’s a Roblox game called Roll Your Heroes. Can you join it?” searches for the title and sends the matched place to Roblox. “Open my browser go on Netflix go on my account Moon and put what I was watching” uses the signed-in browser and Netflix’s visible Continue Watching controls. “Check my emails and tell me if there’s anything new” reads visible unread labels locally. Select Gmail or Outlook.com under Island. Use “open Instagram messages” for your Instagram inbox. For Windows input, try ‘type "Blue moon" into the Search field in Opera GX’ or ‘click Search in Opera GX’. Actions require a unique, visible control and keyboard focus for typing.

## Jobs and screen watch

“Could you close Notepad and then open my browser?” sends a normal close request to the named window and then starts your remembered browser (or the Windows default). A save dialog stops the remaining steps so you can handle your work. Ask for the remaining action when ready. “Open Notepad, then maximize it” runs named app and window actions in order. Enable Open apps and Manage windows. A failed step stops the job. Stop job cancels remaining steps.

For screen watching, choose a vision-capable Claude model, enable Screen snapshot and Claude API, and turn on timed screen sharing under Island. Say “watch my screen and tell me when the download finishes”. Sophia checks the primary display at fifteen-second intervals after each completed check, for at most five minutes. Images are sent to Anthropic and use API credits. Say “stop watching” or click Stop watching to end future checks.

## Reminders

Type “remind me Friday at 6pm to call Alex”, “remind me tomorrow at 4pm to buy milk” or use an ISO date such as 2027-03-12. Calendar also has an exact date/time form and a list with removal controls. Times use the PC's local timezone. Reminders persist locally and fire while Moon runs. Overdue reminders appear on reopening.

## Attachments and opening destinations

Drop a file onto the island, then ask a question. Text and DOCX work with a configured local Ollama or Claude model. PDFs, PNG, JPEG and WebP require a compatible Claude model. The maximum file size is 20 MB. Extracted PDF text is capped at 48,000 bytes; other extracted text must fit within 12,000 UTF-8 bytes. Trusted uses your saved Claude permission when you send a file. Guarded asks on each send. Click the file label to remove it before sending.

Enable Open apps under Permissions. Type “open Notepad”, an exact Start menu shortcut name, or “open example.com”. Website links open in the default browser. When Windows brings a matching destination window forward, a pulsing blue border highlights it. The border passes clicks through. Guarded asks before launch and Trusted allows enabled launches immediately.

## AI and media

In AI model, choose Anthropic, save your API key to Windows Credential Manager and load the available models. The key stays in the same Windows Credential Manager entry used by earlier releases. Provider and model selections are also saved outside WebView storage. Enable Claude API in Permissions. Local conversation is available with an installed Ollama model. Time, timer, reminders and arithmetic work offline. New installs start in Trusted with Media, Open apps and Local AI enabled. Automatic player pop-ups are on by default. On upgrade, existing permission and frame preferences carry over. Select Trusted, enable Media and choose Automatic in Frames for hands-free playback. Pausing or changing tracks updates an open player. Click a player that appeared automatically to keep it open.

To use Groq, choose Groq API in AI & usage, save a key from console.groq.com and enable Groq API in Permissions. The key is stored separately in Windows Credential Manager. Groq can be used for chat, planning, screen questions and desktop tasks. Desktop tasks need a model that supports tools, and image input is recommended. When Groq limits requests, Moon waits for the time Groq asks for, up to 40 seconds, so longer tasks can be slow on a small plan. PDFs, web research, skill summaries, game comments and Away replies still need Claude.

## Window control

Enable Manage windows under Permissions. Type “minimize Notepad”, “maximize Notepad”, “restore Notepad” or “switch to Notepad”. You can also use the exact main-window title.

## Control panel and voice commands

The collapsed clock shows a live five-bar microphone meter during a hands-free session. Silence returns the bars to their resting height. The Control panel groups personalization, voice, browser memory, coding and frame settings. AI & usage shows locally stored Claude token totals from this version forward and a pre-tax euro estimate using standard supported model prices and the displayed exchange rate. External coding sessions use their own account.

Say “This is my web browser Opera GX, remember it”, “what do you remember?”, or “forget my browser”. General preferences can be edited under Memory and defaults. To launch an experience, say “play Brookhaven on Roblox” or “join Roblox 4924922222”. Choose a number if there are several matches. “Open Minecraft Java” opens the Minecraft Launcher. “Play chess with me” starts an offline game.

For coding, choose a project directory and enable Coding assistant under Permissions. Say “ask Codex to …” or “ask Claude Code to …” to start an interactive terminal using the installed CLI and its own sign-in.

## Building

Use x64 Windows, Rust MSVC, Windows SDK, .NET Framework, the Tauri CLI and Inno Setup. From this directory run:

    cargo tauri build --no-bundle
    ./desktop/build.ps1 -Output (Join-Path $PWD 'src-tauri/target/release/MoonDesktop.exe')

Use voice/prepare.ps1 to stage the pinned English model and NAudio/Vosk libraries in the release directory before compiling the desktop helper. Pass SpeechDir (the staged release directory), DesktopBinary, MoonBinary and RuntimeInstaller to packaging/Moon.iss as Inno Setup defines. They point to MoonDesktop.exe, moon.exe and Microsoft's small WebView2 installer (MicrosoftEdgeWebview2Setup.exe). Use the actual Cargo target directory if customized. The productName field in src-tauri/tauri.conf.json supplies the runtime assistant name.





## Version 0.16

Connect an installed Claude Code CLI under Control panel → AI & usage → Chat provider → Claude Code. Choose Sign in to Claude Code if needed, complete the CLI flow, then check the connection. Enable Coding assistant in Permissions. The CLI uses its own sign-in for chat and planning. Picture attachments and screen watching still use the Claude API. API usage charts show API token totals and estimated spend per model. CLI and local-model activity are outside that ledger.

Spoken and typed requests share the same action router. Claude API, Claude Code or a configured Ollama model can turn unfamiliar requests into ordered actions. For a task inside a named window, the model can inspect visible accessibility labels and choose the next click or text field after each action. The eight-action limit, Stop job and permission settings apply. Password fields are excluded. Windows, games and websites vary in which controls they expose.

Open the Chess frame for an offline game or select Puzzles and a mate distance. The puzzle engine computes legal king-and-queen endgames with forced mate in exactly one, two or three moves and defends against your moves. Undo takes you back to your previous turn. Puzzle history is saved locally.

Moon opens requested sites in their own browser window. Ask to move that window to the other screen, or specify its Windows display number. For pictures, request a particular one, for example “put the second picture on my other screen”. The original-resolution file opens separately when available. The app reports a foreground restriction or missing display if Windows declines the request. Chat clears finished action acknowledgments after a short delay, and replaces the previous result on the next request.

## Desktop agent in 0.19

Choose a Claude API model with image input. In Permissions, enable Claude API, Manage windows and Screen snapshot. Enable Open apps to launch a missing app and Send messages to deliver a Discord draft. The agent binds to one Windows window, captures its client area at up to 1,024 pixels wide, and sends the image and available accessibility labels to Claude. Each turn proposes one tool and its expected result. The loop checks the next observation, with a limit of 18 turns or three minutes. Esc or Ctrl+Alt+Backspace stops a live task. Held game inputs are released on exit.

To dictate a Discord message, say “tell Maya on Discord I’ll be late”. Sophie shows the recipient and exact text. Say “send it” to approve and send that one message, “actually say …” to change the text, or “cancel that message” to discard it. A draft older than two minutes is shown again before it can be sent. Names must match Discord, or a nickname you saved, such as “remember that Omar is my brother”. Guarded still asks for screen access with a click, so hands-free sending needs Trusted.

Try **Island → Desktop agent → Try Discord dry run** for an offline simulation. It presents the recipient and exact draft and verifies simulated delivery after approval. The Dry run switch also previews live tasks. In Trusted, account-specific approval overrides are configured by exact Windows process name. Open Step history to inspect recent action records and thumbnails. Clear step history removes them from local storage.

Spotify and browser actions depend on the controls visible in the named window. Minecraft Java movement and mining require the default game directory, one Java client, a Singleplayer title, and a client log confirming a private integrated server. When the client cannot establish those conditions it stops. Roblox supports observations and suggestions. The desktop agent disables gameplay input in Roblox.

Run the fixture tests with `node tests/agent.cjs` and `node tests/cursor-markers.cjs` from the Moon directory. The offline fixtures exercise action planning, marker numbering and redaction, plus screenshot opt-in separately from live services and user accounts.

## Cursor and action trail in 0.42

During desktop control, Sophia outlines named UI targets and displays a numbered, click-through marker for each action. Click, double-click, right-click, drag, scroll and typing use distinct marks; the small method label identifies Windows UI Automation, browser targeting or mouse input. Password and hidden fields never show typed characters. The overlay follows the correct display using physical screen coordinates.

Open **Control panel → Island → Cursor and click trail** to choose arrow, dot or ring, size, glow, labels, marker lifetime and reduced motion. History screenshots are off by default; enabling the setting stores them in local WebView storage on this PC. Without that option, history retains action details and markers only. Replay is available for saved screenshot steps.

## Skills in 0.27

Say “Show me your skills” or open Skills under Control panel → Island. Enable **Read-only skills** under Permissions. Run a card or say “Run ComponentsReport” or “Run CheckUpReport”. In Trusted mode you can skip the confirmation after your first run. Guarded asks each time. Results and exports stay beside Moon in the reports folder. Save to history to keep searchable copies. Select two reports to compare their fields.

AI summaries are off by default. When enabled, Claude receives check labels, statuses, and recommendations. The separate identifiers option includes BIOS serial and adapter MAC addresses. Raw values, account names, and logs stay local. With a saved or opened report in the current session, ask “Why is this a warning?” after closing the gallery. You can review the same reasons locally in the report.

### Add a skill folder

1. Copy either example under skills beside Moon.exe to a new folder with a unique name. Restart Moon after changing skill files.
2. Set the matching name, display name, description, icon, category, version, details, Windows platform, read-only permission, admin flag, and output formats in skill.json. Add optional exact phrasing aliases.
3. In collector.ps1 list one approved check per line using Collect followed by Inventory, Storage, Devices, Firmware, Updates, Security, Performance, or Network. These files are read as plans. Moon runs its bundled PowerShell collector for each approved check. Any other statement makes the card unavailable.
4. Put the report title in report.txt. Reports render the returned sections using the shared template.

The checkup uses local Windows data, including update history, the configured DNS servers, and gateway reachability. A public ping is available on the checkup confirmation and is off by default. No speed test is run. Battery wear is read from Windows battery capacity data when the hardware exposes it. The GLPI CSV is a single machine row with inventory fields for mapping in a CSV import.

### Portable use

Place portable.flag, Moon.exe, MoonDesktop.exe, their runtime files, and the skills folder on a writable drive. Launch Moon.exe directly on a Windows machine with WebView2 installed. App settings and WebView profile stay in the data and webview folders beside Moon. Exports and history stay in reports. The Claude key is held for the session. Clear history removes saved history entries. Windows can keep its own execution and security records.

## Wordle

Say “play Wordle” or open it from the control panel. Choose English, French, or Portuguese and a length from four to eight. Daily uses the local calendar date. Unlimited deals from a saved shuffled bag. The IT mode uses the smaller built-in technology lists. Accent-free guesses are accepted, and the stored spelling appears at the end. The optional Claude comment is available after a game and off by default.

To add words, edit the appropriate language and length JSON in ui/word-data. Both arrays contain original spellings. Keep normalized forms unique and every answer in the allowed list. Update the count in index.json and credit any new source in NOTICE.txt. Languages also need an entry in the picker, localized strings and reactions, and a curated technology list in ui/wordle.js. The gallery hides a length below 300 answer candidates.

## Companion, alerts and offline games

The Control panel uses a midnight-blue animated core for idle, listening, thinking, working, approval, reply and error states. Choose Full, Reduced or Off motion and Midnight blue, Violet or Teal under Island settings. Reduced-motion system preferences are respected.

Say “play Snake”, “play Minesweeper” or “play a typing speed test” for offline mini-games. Their game state and scores stay on this PC; they do not call the model or use a network connection. Wordle remains a separate frame with its own local word lists and settings.

### Away mode

Away mode is opt-in and starts only after a review confirmation. Hold watches UI Automation text locally and notifies without sending. Draft mode can ask Claude to suggest a reply for an exact allowlisted Discord contact, but never sends it. Chat mode can send short replies only in Trusted mode with Send messages enabled and Discord explicitly listed as a trusted app. It identifies itself as “Sophie, Moon’s AI assistant.” Visible message text is sent to Claude in Draft and Chat modes. Sessions are limited to 30 minutes and 20 replies, with lower limits selectable in the panel. Stop, Escape and the global stop action end the session. Opera GX and Roblox support monitor-only Hold mode; automatic replies are currently Discord-only.
