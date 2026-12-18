# Handoff: 2026-12-18 10:46, Codex

**Starts from:** af00b43
**Ends at:** design/living-island-v4, PR #18

## Done
- Adapted the Living Island V4 HTML reference to the real island, chat, voice preview, quick access, games, settings, confirmations and detached tools. Dark by default, optional light appearance.
- Shared moon, softer pointer response, animated bridge and cover tint. The hover player and full player use the real transport. Lyrics stay opt-in. The current line wraps in the compact island, with timing controls in both players.

## Tested, and how
- Compared the reference and the project UI in an isolated Edge renderer. Used sample media, timed lyrics, microphone state and a simulated native bridge. Inspected screenshots, bounds and pointer targets at 100%, 125% and 150% with the main 720 × 560 viewport.
- At all three scales, used pointer input to hover, pause, play, skip, open and close Lyrics, collapse and reopen, switch between quick access, Games, Settings and Music, and checked a typed draft, Stop visibility and Esc. Verified a long cue at 150%. Measured the wave following the pointer and staying still with reduced motion.
- Inspected light appearance, Wordle, chess puzzles and the utilities. Checked detached player, chess, calculator, notes and timer using their configured logical window sizes. Git diff whitespace check passed.

## Not tested, or broken
- No native Tauri run, real Windows hit regions, live playback, LRCLIB requests, microphone capture, installer or release. Check the branch workflow for offline fixture results.

## Still in progress (files to leave alone)
- PR #18 owns the seven UI files listed in PLAN.md until merged. The separate worktree is based on origin/main. The original checkout was left intact.

## Decisions
- Kept the real tools, permission checks, Stop and existing media actions. Used Add file and All tools in the quick bar. The preview's simulated data, desktop wallpaper, demo audio and unsupported player actions were excluded.
- The compact lyrics height applies only in idle mode. The narrow detached player shows one synchronized line at a time. Light appearance is a local visual preference.

## Next step
- Review PR #18. Check the native overlay on Windows before releasing, especially the player, detached tools and switching tabs during a task.
