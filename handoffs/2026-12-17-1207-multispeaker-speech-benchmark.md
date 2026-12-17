# Handoff: 17 December 2026, 12:07, multispeaker speech benchmark

**Starts from:** `04855e8` on `origin/main`
**Ends at:** local commit on `codex/speech-local-benchmark` (not pushed)

## Done
- Added an optional local Parakeet TDT 0.6B v3 candidate engine. Sophie continues using the existing streaming Vosk path for partial feedback and uses Parakeet for the final transcript when installed; Vosk remains the fallback.
- Added a one-second transcript review in the composer before a dictated request is submitted. Editing the transcript or stopping listening cancels the automatic submit.
- Added explicit local engine status, model attribution, pinned hashes, and an opt-in model installer outside Moon’s application installer.
- Added a local benchmark that compares Vosk and Parakeet on WAV recordings, reports word error rate, exact matches and cold-start timing, and breaks results down by speaker.
- Included the reported real-world example phrases in the benchmark manifest. Instructions explain how to add a second speaker’s recordings without uploading them.

## Tested, and how
- `node tests/request-flow.cjs` passed, including the transcript preview, edit-to-cancel, and timer behavior.
- `node tests/voice-benchmark.cjs` passed for normalization, edit distance, and score calculations.
- PowerShell parser checks passed for `voice/install-parakeet.ps1` and `voice/prepare.ps1`.
- `git diff --check` passed.
- Built `SophiaVoice.exe` with `voice/prepare.ps1` and ran Parakeet on a generated silence WAV. This confirmed the local runtime and model load; silence is not an accuracy test.
- The offline suite passed earlier in this work session; the later transcript-specific change was separately covered by `request-flow.cjs`.

## Not tested, or broken
- No natural command recordings from the owner or a second speaker were available. There is no measured claim that Parakeet improves accuracy for either person yet.
- No live microphone, full Moon build, installer, live YouTube/Discord task, or warm-session latency comparison was run.
- The optional Parakeet model download is about 487 MB and remains a separate opt-in local install; it is not bundled in Moon’s installer.

## Still in progress (files to leave alone)
- Need short, consented command recordings from at least two people before selecting the default engine or claiming cross-speaker improvement.
- Do not push or build a user installer until the real-audio comparison is reviewed.
- The preceding Freefall handoff says to leave `AGENTS.md` and `PLAN.md` unchanged while PR #5 is open. They were left untouched here.

## Decisions
- Use an offline multilingual candidate so recognition is not trained around a single owner’s recordings; evaluate with separate per-speaker scores rather than assuming different voices will perform equally.
- Keep the existing safety gates and action flow. The one-second transcript preview lets a person catch a mistaken phrase before it becomes an action.
- Keep the model out of the main installer until accuracy, memory use, and latency are measured on actual commands.

## Next step
- Provide WAVs for the listed phrases from at least two consenting speakers, using one file per phrase and matching manifest IDs. Run `node voice/benchmark.cjs --helper "$env:TEMP\MoonSophieVoiceCheck\SophiaVoice.exe" --audio "<recordings-folder>"`, inspect per-speaker results and latency, then decide whether Parakeet is a good default and whether to package the update.
