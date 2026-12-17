# Handoff: 2026-12-17 19:13, Codex

**Starts from:** `bc40f8a` (`origin/main`)
**Ends at:** branch `fix/player-controls-lyrics-pdf`, pull request #13

## Done

- Prevented player transport buttons and chat controls from initiating window dragging. The detached player can still be moved from its moon/title grab area.
- Made the microphone button circular in both active and idle states.
- Changed long compact lyrics to pan across the available width. Full lyrics can wrap and scroll instead of being clipped.
- Added a file picker/drop label that lists supported types and the 4 MB size limit.
- Added local selectable-text PDF extraction. PDF text remains attached to the chat until removed, so follow-up questions include the same document. Document contents are marked as untrusted reference material in the model request.
- Preserved provider confirmation and other permission checks. PDF text is sent only through the user's selected model. Scanned image-only PDFs report that OCR is not available.
- Updated `PLAN.md` with the active branch and touched files.

## Tested, and how

- `cargo check --manifest-path src-tauri\Cargo.toml` passed on Windows. It reports an existing unused `Manager` import warning in `src/music.rs`.
- `git diff --check` passed.

## Not tested, or broken

- No offline or webview test suite was run in this turn.
- No live playback, mic, drag behavior, or PDF conversation was tested in the running app.
- PDFs without selectable text need OCR, which is not included.
- The installer was not built.

## Still in progress (files to leave alone)

- This branch is ready for review; do not merge it until reviewed.
- `ui/agent.js`, `ui/dictation.js`, and `ui/moon.css` remain reserved for the Discord branch.
- `ui/conversation.js`, `ui/index.html`, `voice/*`, and `tests/*` remain reserved for the speech branch.

## Decisions

- PDF parsing happens on-device with `pdf-extract`; extracted text is limited to 48,000 bytes per request and the input file to 4 MB.
- Keep PDF reference context visible/removable across follow-up questions in the active chat.

## Next step

- Review PR #13 and try the branch in Moon. If accepted, merge through GitHub Actions. No installer was built locally.
