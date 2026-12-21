# Handoff: 2026-12-21 12:00, Khodor-Jarkas

**Starts from:** f37ff51 (main, after PR 29)
**Ends at:** branch `feat/app-groups`, draft pull request

## Done
- **App groups.** A group is a saved list of apps, websites and folders, under any name; the word "station" is not needed.
  - "Open my work stuff" (also launch, start, load, bring up) opens every item. Websites open in the browser chosen in Settings, folders in File Explorer, and apps by name.
  - "Close my work stuff" (also quit, exit, shut down) lists the matching open windows and asks before closing them. Each window is asked to close, so apps with unsaved work still ask to save. A browser window showing one of the group's sites is closed whole, and the confirmation says so.
  - "Save what's open as work" saves the open apps as a group. The browser is saved by name, not its tabs.
  - Words like "my", "the", "stuff", "apps" and "setup" are ignored, so "my work stuff" finds a group called "work".
  - Only saved names match, so "open my browser" works as before unless a group is called "browser".
- **Settings → Controls → App groups:** one group per line, `work: Discord, Notion, github.com, C:\Users\you\Projects`. At most 20 groups of 12 items.
- `desktop/Destination.cs` opens a folder path in File Explorer.
- `PLAN.md` is up to date: the mic keybind (PR 26) and picture search (PR 29) moved to Done.

## Tested, and how
- `node tests/run-offline.cjs`: all pass.
- A scratch script ran `context.js` alone and checked the routing (open, close, other verbs, unknown names, save) and which windows belong to a group (apps, sites in a browser, folders, apps with similar titles). All checks pass.
- I didn't add tests under `tests/`, because those files belong to Codex's speech work.

## Not tested, or broken
- Not compiled locally; the full GitHub build checks the desktop helper.
- Not tried in the installed app.
- "Save what's open" stores process names. Most match their Start menu name (Discord, Spotify, Steam, Notepad), but some don't (Code is "Visual Studio Code"). Fix those in Settings.
- Groups are not part of the memory export.

## Still in progress (files to leave alone)
- The rows under In progress in `PLAN.md`.

## Decisions
- Closing always asks first and lists every window, as the existing "close everything except" already does.
- The groups live on this computer only (localStorage), like other Settings.

## Next step
- In the installed app, make a group with an app, a site and a folder, then open and close it.
