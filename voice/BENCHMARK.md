# Sophie voice benchmark

This compares the current small Vosk recognizer with the optional local Parakeet model on actual WAV recordings. It runs both recognizers on this PC and does not send audio to a speech API. The project keeps no copies of your recordings or benchmark output.

To install the optional candidate model first, run `powershell -ExecutionPolicy Bypass -File voice/install-parakeet.ps1`. It downloads about 487 MB and uses more memory than Vosk. The install is outside the Moon installer and can be skipped; Vosk remains the fallback. See `voice/PARAKEET-NOTICE.md` for model attribution.

1. Record each command in `voice/benchmark-commands.json` as a separate PCM WAV file named `<id>.wav` in a folder outside the repo.
2. Keep the wording natural. Use the same microphone and normal speaking distance Sophie will get in daily use. To check speaker independence, add the same commands from a second consenting speaker and change each row's `speaker` and `id`.
3. Build the helper with `voice/prepare.ps1 -OutputDirectory <release-folder>` or use the `SophiaVoice.exe` from a local Moon release build.
4. Run:

   ```powershell
   node voice/benchmark.cjs --helper "<release-folder>\SophiaVoice.exe" --audio "<recordings-folder>"
   ```

The report shows exact command matches, word error rate, per-speaker exact counts, the text each engine heard, and median cold-start time. Cold-start includes process and model loading; Sophie keeps a model loaded during a hands-free session, so this is not the warmed per-utterance latency. Transcripts are printed only to the local terminal. If Parakeet is unavailable, the report says so rather than silently treating Vosk as Parakeet.

The default phrase list comes from the real examples already reported for Sophie. Add or remove rows before recording; keep the expected transcript exactly as spoken, including filler words, so scores remain honest.
