# Cross-platform architecture

## Product targets

| Platform | System audio | Microphone | Startup behavior |
|---|---|---|---|
| macOS | ScreenCaptureKit | ScreenCaptureKit/AVFoundation | Login item + menu bar |
| Windows | WASAPI loopback | WASAPI capture | Startup app + system tray |
| Linux | PipeWire monitor | PipeWire | Autostart + tray; PulseAudio fallback |

## Shared layers

The capture layer is platform-specific. Everything after normalized PCM audio is shared:

```text
Native system audio ─┐
                     ├─> 16 kHz mono PCM mixer
Native microphone ───┘
                           │
                           ├─> encrypted local recording
                           └─> rolling transcription windows
                                      │
                                      ├─> provisional live text
                                      └─> finalized timestamped segments
                                                   │
                                                   ├─> transcript editor
                                                   ├─> Leetim summary/actions
                                                   └─> local/Drive export
```

## Live transcription contract

Each platform adapter emits 16 kHz mono PCM frames with a monotonic timestamp and source label:

```json
{
  "timestampMs": 12400,
  "source": "system|microphone",
  "sampleRate": 16000,
  "samples": "binary PCM"
}
```

The shared engine:

1. Mixes system and microphone streams while retaining source provenance.
2. Buffers 5-second windows with a 1-second overlap.
3. Runs Whisper on each window.
4. Publishes low-latency provisional text.
5. Reconciles overlap and freezes final timestamped segments.
6. Saves periodic checkpoints so a crash does not lose the meeting.

## Transcript states

- **Listening** — audio is arriving but speech has not been detected.
- **Provisional** — current line may change as more audio arrives.
- **Final** — reconciled text with timestamps.
- **Corrected** — manually edited by the user; never overwritten by the model.

## Technology decision

### Personal macOS build

SwiftUI + ScreenCaptureKit + whisper.cpp offers the shortest path to a private working build on the current M1 Pro.

### Cross-platform launch build

Use a shared Rust core with `whisper.cpp`/`whisper-rs`, SQLite, encryption, chunk reconciliation, and export logic. Add a Tauri desktop UI and thin platform capture adapters:

- Swift adapter for ScreenCaptureKit.
- Rust/Windows adapter for WASAPI loopback.
- Rust/Linux adapter for PipeWire.

This avoids forcing the least-capable cross-platform capture API onto every operating system while keeping transcript behavior identical.

## Product requirements

- Recording never starts without user confirmation.
- A persistent recording indicator is always visible.
- The live transcript is visible during capture.
- Audio and transcripts default to local storage.
- Cloud transcription is optional per meeting.
- Users can correct live text without losing the original audio timestamp.
- Users can delete audio independently from reviewed notes.
- Meeting retention and Drive sync are opt-in.
