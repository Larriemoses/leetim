import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var app: AppModel
    @AppStorage("whisperBinaryPath") private var binaryPath = ""
    @AppStorage("whisperModelPath") private var modelPath = ""
    @AppStorage("useNigerianTranscriptionContext") private var useNigerianContext = true
    @AppStorage("transcriptionVocabulary") private var transcriptionVocabulary = ""

    var body: some View {
        Form {
            Section("Recording permissions") {
                LabeledContent("Screen & system audio", value: app.capture.screenPermission.label)
                LabeledContent("Microphone", value: app.capture.microphonePermission.label)
                HStack {
                    Button("Refresh status") { app.capture.refreshPermissions() }
                    if app.capture.screenPermission == .denied || app.capture.microphonePermission == .denied {
                        Button("Open Privacy Settings") { app.capture.openPrivacySettings() }
                    }
                }
                Text("Leetim checks the system status before recording and requests each permission only once.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Availability") {
                Toggle(
                    "Launch Leetim when I log in",
                    isOn: Binding(
                        get: { app.launchAtLogin.isEnabled },
                        set: { app.launchAtLogin.setEnabled($0) }
                    )
                )
                if app.launchAtLogin.requiresApproval {
                    Button("Approve in Login Items") { app.launchAtLogin.openLoginItemSettings() }
                }
                if let error = app.launchAtLogin.errorMessage {
                    Text(error).font(.caption).foregroundStyle(.red)
                }
                Text("This becomes available after Leetim is installed as a macOS application.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Local transcription") {
                LabeledContent("Status") {
                    Label(
                        WhisperInstallation.isReady ? "Ready" : "Setup required",
                        systemImage: WhisperInstallation.isReady ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"
                    )
                    .foregroundStyle(WhisperInstallation.isReady ? .green : .orange)
                }
                TextField("whisper-cli path", text: $binaryPath)
                TextField("Whisper model path", text: $modelPath)
                Text("Leetim automatically detects Homebrew's whisper-cli and looks for \(WhisperInstallation.modelFilename) in Library/Application Support/Leetim/Models.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Names and local context") {
                Toggle("Improve Nigerian names and places", isOn: $useNigerianContext)
                TextField(
                    "Custom names, organisations or technical terms",
                    text: $transcriptionVocabulary,
                    axis: .vertical
                )
                .lineLimit(3...6)
                Text("Separate terms with commas or new lines. Leetim uses these spellings to guide recognition without uploading the recording.")
                    .font(.caption).foregroundStyle(.secondary)
            }
            Section("Privacy") {
                LabeledContent("Recording location", value: MeetingStore.rootURL.path)
                Text("Leetim never starts a recording without confirmation and keeps recordings local by default.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }.padding(20)
    }
}
