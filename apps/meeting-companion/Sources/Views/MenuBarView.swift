import SwiftUI

struct MenuBarView: View {
    @EnvironmentObject private var app: AppModel
    @Environment(\.openWindow) private var openWindow

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack {
                if app.capture.isRecording { RecordingPulse() } else { LeetimMark(size: 24) }
                VStack(alignment: .leading) {
                    Text(app.capture.isRecording ? "Recording meeting" : "Leetim Meeting Companion").font(.headline)
                    Text(app.capture.isRecording ? app.capture.elapsed.formattedDuration : "Private, local meeting notes").font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                Image(systemName: "lock.fill").font(.caption).foregroundStyle(.mint)
            }
            if !app.capture.isRecording {
                if app.capture.screenPermission == .denied || app.capture.microphonePermission == .denied {
                    VStack(alignment: .leading, spacing: 8) {
                        Label("Recording permission needs attention", systemImage: "exclamationmark.shield.fill")
                            .font(.callout.bold()).foregroundStyle(.orange)
                        Text("Leetim will not ask repeatedly. Confirm access in System Settings, then refresh.")
                            .font(.caption).foregroundStyle(.secondary)
                        HStack {
                            Button("Open Privacy Settings") { app.capture.openPrivacySettings() }
                            Button("Refresh") { app.capture.refreshPermissions() }
                        }
                    }
                    .padding(11)
                    .background(.orange.opacity(0.09), in: RoundedRectangle(cornerRadius: 10))
                }
                Toggle("Participants have been informed", isOn: $app.consentConfirmed)
                    .toggleStyle(.checkbox)
                Button { Task { await app.startRecording() } } label: { Label("Start recording", systemImage: "record.circle") }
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
                Button(role: .destructive) { Task { await app.stopRecording() } } label: { Label("Stop and transcribe", systemImage: "stop.fill") }
                    .buttonStyle(.borderedProminent)
            }
            if let notice = app.notice { Text(notice).font(.caption).foregroundStyle(.red) }
            Divider()
            Button { openWindow(id: "main") } label: { Label("Open meeting library", systemImage: "rectangle.stack") }
            SettingsLink { Label("Settings", systemImage: "gearshape") }
            Button { NSApplication.shared.terminate(nil) } label: { Label("Quit Leetim", systemImage: "power") }
        }
        .padding(18).frame(width: 340)
    }
}

private extension TimeInterval {
    var formattedDuration: String {
        let value = Int(self)
        return String(format: "%02d:%02d:%02d", value / 3600, (value % 3600) / 60, value % 60)
    }
}
