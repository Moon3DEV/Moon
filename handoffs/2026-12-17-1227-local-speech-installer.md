# Handoff: 17 December 2026, 12:27, local speech installer

**Starts from:** `d137be7` on `codex/speech-local-benchmark`
**Ends at:** local handoff commit on `codex/speech-local-benchmark` (not pushed)

## Done
- Built Moon 0.44.17 from the speech-update branch and packaged a separate installer at `installer-artifact/0.44.17-speech-local/Moon-x64-Setup.exe`.
- Kept the earlier `0.44.17-freefall-local` installer intact.
- The Parakeet model remains an optional local download and is not included in the installer. This PC already has it in `%LOCALAPPDATA%\Moon\speech`; new PCs without it use Vosk fallback.
- The user's correction clarified that sample recordings are only for measuring accuracy across speakers, not required to use or install Sophie.

## Tested, and how
- The Tauri release build completed with Tauri CLI 2.13.1. It emitted one unrelated existing warning about the unused `Manager` import in `src-tauri/src/music.rs`.
- The desktop helper built, and `MoonDesktop.exe --test-window-resolution` passed.
- The compiled `MoonDesktop.exe --voice-test` loaded Parakeet and processed a generated silence WAV. This verifies model/runtime loading only, not speech accuracy.
- `node tests/request-flow.cjs` and `node tests/voice-benchmark.cjs` passed earlier in this work session; PowerShell syntax checks passed for the model installer and helper build scripts.
- Inno Setup 6.7.4 compiled the installer successfully. Microsoft WebView2 standalone package signature and size were verified before packaging.
- Installer SHA-256: `2E288292F005C7CC5140D92318B5DE861206023EBA02115A9C13C2EBC4110A9A`.

## Not tested, or broken
- No live microphone commands or multi-speaker accuracy benchmark were run.
- The installer was built but not installed or exercised in a live Moon session.
- WebView UI integration tests were not run locally.

## Still in progress (files to leave alone)
- The installer is a local artifact; no push or GitHub Actions run was started.
- Leave `AGENTS.md` and `PLAN.md` unchanged while PR #5 remains open, as directed by the prior handoff.

## Decisions
- Do not require the user to upload voice samples to install Sophie. Recordings are only needed to compare recognition accuracy by speaker.
- Package the code so the locally installed Parakeet candidate is available on this PC, but do not claim cross-speaker improvement until real commands are compared.
- Keep the candidate model outside Moon's installer to avoid adding about 487 MB to the installer.

## Next step
- User can install and try the local artifact. After actual voice testing, decide whether the branch is ready to push; use real recordings only if a measured comparison is wanted.
