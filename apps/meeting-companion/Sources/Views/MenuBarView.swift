import SwiftUI

struct MenuBarView: View {
    @EnvironmentObject private var app: AppModel
    @Environment(\.openWindow) private var openWindow

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                Image(systemName: app.capture.isRecording ? "record.circle.fill" : "waveform.badge.mic")
                    .foregroundStyle(app.capture.isRecording ? .red : .cyan)
                VStack(alignment: .leading) {
                    Text(app.capture.isRecording ? "Recording meeting" : "Meeting Companion").font(.headline)
                    Text(app.capture.isRecording ? app.capture.elapsed.formattedDuration : "Private, local meeting notes").font(.caption).foregroundStyle(.secondary)
                }
            }
            if !app.capture.isRecording {
                Toggle("Participants have been informed", isOn: $app.consentConfirmed)
                    .toggleStyle(.checkbox)
                Button("Start recording") { Task { await app.startRecording() } }
                    .buttonStyle(.borderedProminent).disabled(!app.consentConfirmed)
            } else {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Circle().fill(.red).frame(width: 7, height: 7)
                        Text("Live transcript").font(.caption.bold())
                        Spacer()
                        Text("Listening").font(.caption2).foregroundStyle(.secondary)
                    }
                    if let latest = app.liveTranscript.segments.last {
                        Text(latest.text)
                            .font(.callout)
                            .foregroundStyle(latest.state == .provisional ? .secondary : .primary)
                            .lineLimit(4)
                    } else {
                        Text("Waiting for speech…")
                            .font(.callout).foregroundStyle(.secondary)
                    }
                }
                .padding(10)
                .background(.quaternary, in: RoundedRectangle(cornerRadius: 10))
                Button("Stop and transcribe", role: .destructive) { Task { await app.stopRecording() } }
                    .buttonStyle(.borderedProminent)
            }
            if let notice = app.notice { Text(notice).font(.caption).foregroundStyle(.red) }
            Divider()
            Button("Open meeting library") { openWindow(id: "main") }
            SettingsLink { Text("Settings") }
            Button("Quit Leetim") { NSApplication.shared.terminate(nil) }
        }
        .padding(16).frame(width: 320)
    }
}

private extension TimeInterval {
    var formattedDuration: String {
        let value = Int(self)
        return String(format: "%02d:%02d:%02d", value / 3600, (value % 3600) / 60, value % 60)
    }
}
