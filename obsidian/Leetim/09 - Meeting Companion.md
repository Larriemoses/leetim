---
type: product-track
project: Leetim
status: proposed
priority: urgent-personal
updated: 2026-11-30
tags:
  - leetim/meeting-companion
  - macos
  - transcription
---

# Leetim Meeting Companion

## Objective

Build a private cross-platform assistant that records consented meetings, captures both system and microphone audio, shows a live timestamped transcript, and sends the transcript to Leetim for summaries, decisions, action items, and searchable Knowledge. macOS is the urgent first adapter; Windows and Linux follow the same shared transcript contract.

## Product boundary

This is a companion desktop application, not a background feature inside the hosted Next.js page. The web product can display, search, summarize, and sync meeting records, while a signed native adapter performs privileged audio capture on each operating system.

## Recommended model strategy

### Personal default — local

- Engine: `whisper.cpp`
- Model: `large-v3-turbo-q5_0`
- Approximate model size: 547 MiB
- Reason: private, offline-capable, Apple Silicon optimized, and suitable for an M1 Pro with 16 GB memory.

Use unquantized `large-v3-turbo` (about 1.5 GiB) when transcription quality matters more than battery and speed.

### Optional cloud acceleration

- Provider: Groq, not Grok
- Model: `whisper-large-v3-turbo`
- Purpose: very fast transcription when online.
- Privacy rule: explicit opt-in per meeting; local remains the default.

### Post-processing

Use Leetim's existing text router to create:

- Meeting summary
- Decisions
- Action items with owners and dates
- Questions and unresolved issues
- Follow-up email draft
- Approved Knowledge entry

## Architecture

```mermaid
flowchart LR
  M[Zoom / Meet / Teams] --> SC[ScreenCaptureKit system audio]
  MIC[Microphone] --> AV[Microphone audio]
  SC --> MIX[Local audio session]
  AV --> MIX
  MIX --> FILE[Local encrypted recording]
  FILE --> W[whisper.cpp]
  W --> T[Timestamped transcript]
  T --> L[Leetim summarizer]
  L --> K[Private Meeting Knowledge]
```

## Cross-platform capture

| Operating system | Capture technology |
|---|---|
| macOS | ScreenCaptureKit |
| Windows | WASAPI loopback |
| Linux | PipeWire, with PulseAudio fallback |

The product shares transcription, timestamp reconciliation, encrypted storage, editing, summarization, and export. Only privileged audio capture changes by operating system.

## Live transcript experience

Audio is processed in overlapping rolling windows. The interface shows a provisional current line within seconds, then freezes it as a timestamped final segment after the overlap is reconciled. Manually corrected text is marked and never overwritten.

## Why muted speaker volume is not a blocker

ScreenCaptureKit captures the meeting application's audio stream before it reaches the physical speakers. Lowering or muting Mac output volume should therefore not remove the captured system-audio stream. Microphone audio is a separate source and must be captured separately.

## Meeting detection

Use conservative signals rather than recording continuously:

1. Watch for Zoom, Microsoft Teams, Google Meet browser tabs, and other configured applications.
2. Check whether an audio-producing meeting process is active.
3. Optionally correlate with Calendar events.
4. Show a visible prompt: **Meeting detected — Start recording?**
5. Never begin a recording invisibly.

## MVP

### Phase 1 — urgent personal build

- [ ] Swift/SwiftUI menu-bar application.
- [ ] ScreenCaptureKit system-audio capture.
- [ ] Microphone capture.
- [ ] Start, pause, resume, and stop controls.
- [ ] Persistent red recording indicator and elapsed time.
- [ ] Local M4A/FLAC file.
- [ ] Local Whisper transcription.
- [ ] Markdown transcript and meeting summary.
- [ ] Save output to this Obsidian vault or a separate private meeting vault.

### Phase 2 — intelligence

- [ ] Speaker-turn detection/diarization.
- [ ] Proper-name vocabulary hints.
- [ ] Decisions and action-item extraction.
- [ ] Search across past meetings.
- [ ] Send an approved transcript into Leetim Knowledge.
- [ ] Provisional and finalized live transcript states.
- [ ] Crash-safe transcript checkpoints.

### Phase 3 — productization

- [ ] Signed and notarized macOS app.
- [ ] Onboarding for Screen Recording and Microphone permissions.
- [ ] Zoom/Meet/Teams detection rules.
- [ ] Local-only and cloud-accelerated modes.
- [ ] Retention controls and secure deletion.
- [ ] Per-workspace encryption and synchronization.
- [ ] Windows WASAPI capture adapter.
- [ ] Linux PipeWire capture adapter.
- [ ] Shared Rust transcription/session core and Tauri UI.

## Storage layout

```text
Meetings/
  2026/
    2026-11-30 - Project Review/
      metadata.json
      audio.m4a
      transcript.md
      summary.md
```

## Transcript note properties

```yaml
---
type: meeting
date: 2026-11-30
participants: []
source: local-recording
transcription_model: whisper-large-v3-turbo-q5_0
consent_confirmed: true
status: reviewed
---
```

## Safety and privacy requirements

- Obtain participant consent before recording.
- Display a persistent recording indicator.
- Never use hidden or continuous ambient recording.
- Keep local transcription as the default.
- Encrypt recordings at rest.
- Let users delete audio while retaining an approved transcript.
- Do not use meetings for training without separate, explicit consent.
- Respect employer policies and recording laws in every participant's jurisdiction.

## Acceptance tests

- Captures system audio when Mac output volume is muted.
- Captures the user's microphone as a distinct track.
- Does not record without user confirmation.
- Survives a 90-minute meeting without losing audio.
- Produces timestamped text after the meeting.
- Works offline in local mode.
- Deletes audio and derived data when requested.
