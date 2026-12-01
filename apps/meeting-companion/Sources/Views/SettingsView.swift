import SwiftUI

struct SettingsView: View {
    @AppStorage("whisperBinaryPath") private var binaryPath = ""
    @AppStorage("whisperModelPath") private var modelPath = ""

    var body: some View {
        Form {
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
            Section("Privacy") {
                LabeledContent("Recording location", value: MeetingStore.rootURL.path)
                Text("Leetim never starts a recording without confirmation and keeps recordings local by default.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }.padding(20)
    }
}
