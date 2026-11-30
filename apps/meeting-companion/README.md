# Leetim Meeting Companion

A consent-forward meeting recorder and local live transcriber. The macOS capture adapter is the first implementation; Windows and Linux use the same session/transcript contract with native audio adapters.

## Requirements

- macOS 15 or later
- Apple Silicon recommended
- Full Xcode for app signing and packaging
- `whisper.cpp` `whisper-cli`
- `ggml-large-v3-turbo-q5_0.bin` (recommended)

## Development

```bash
swift build
swift test
swift run LeetimMeetingCompanion
```

On first recording, macOS asks for **Screen & System Audio Recording** and **Microphone** permission. Restart the app after granting Screen Recording permission.

Recordings are stored in `~/Documents/Leetim Meetings/` and are local by default.

## Current vertical slice

- Menu-bar UI
- Explicit consent confirmation
- Persistent red recording state
- ScreenCaptureKit system-audio capture
- Separate microphone capture
- Local meeting library
- Local `whisper.cpp` transcription
- Markdown transcript export

## Cross-platform product

See [CROSS_PLATFORM_ARCHITECTURE.md](CROSS_PLATFORM_ARCHITECTURE.md). The production UI and transcript state will be shared, while capture remains native:

- macOS — ScreenCaptureKit
- Windows — WASAPI loopback
- Linux — PipeWire with PulseAudio fallback

Live transcription uses rolling audio windows with overlap. Text first appears as a provisional line, then becomes a final timestamped segment after overlap reconciliation.

## Packaging still required

Install full Xcode, add the target's app sandbox/audio permissions, sign with an Apple Development certificate, notarize, and package as a DMG before external distribution.
