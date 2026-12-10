# Changelog

## Meeting Companion 0.2.3 — 10 December 2026

### Added

- Timestamped caption correction from the meeting library.
- `transcript.raw.txt` preserves Whisper's original output while corrected text
  remains in the normal transcript and metadata.

### Improved

- Tightened Whisper entropy, log-probability and no-speech thresholds.
- Suppresses non-speech tokens and disables temperature fallback loops.
- Collapses nearby repeated decoder segments and runaway repeated clauses.

### Known limitation

- The live-caption interface is present, but rolling audio is not connected to
  Whisper yet. Version 0.2.3 completes transcription after recording stops.

## Meeting Companion 0.2.2 — 8 December 2026

### Fixed

- Detects near-identical speech captured simultaneously by system audio and the
  microphone and keeps only the cleaner system-audio turn.
- Reserves the interruption marker for genuinely different overlapping speech.
- Prevents a played recording or loudspeaker meeting from appearing twice as
  both `You` and `Meeting audio`.

## Meeting Companion 0.2.1 — 8 December 2026

### Fixed

- Replaced changing ad-hoc development signatures with a persistent local
  signing identity so macOS recording permissions survive local app updates.
- Added explicit permission states: not requested, granted and needs attention.
- Prevented repeated screen-recording prompts after the first request.
- Restored meeting history after restarts by decoding ISO-8601 metadata correctly.
- Transcribes the microphone track instead of mistaking near-silent system audio
  for the main voice recording.

### Added

- Nigerian names, places and public-figure transcription context.
- User-editable names and specialist vocabulary.
- Timestamped `You` and `Meeting audio` turns.
- Filler-word and interruption/overlap indicators.
- Copy, Markdown export, plain-text export and meeting renaming.
- Leetim-branded library, menu interface and subtle motion.
- Installable, signed local macOS application packaging.

### Known limitations

- Several remote voices mixed into one meeting-audio channel are not yet
  separated into Speaker 1, Speaker 2 and Speaker 3.
- Contextual web verification will be opt-in after Supabase authentication is
  available in the desktop app.
- Public macOS binaries require Apple Developer ID signing and notarization.

## AI Workspace 0.1.0

- Unified chat and model routing.
- Supabase authentication, chat history, knowledge and activity foundations.
- Document ingestion, web research, image generation and voice input.
