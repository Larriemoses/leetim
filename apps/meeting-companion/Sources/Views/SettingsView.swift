import SwiftUI

struct SettingsView: View {
    @AppStorage("whisperBinaryPath") private var binaryPath = ""
    @AppStorage("whisperModelPath") private var modelPath = ""

    var body: some View {
        Form {
            Section("Local transcription") {
                TextField("whisper-cli path", text: $binaryPath)
                TextField("Whisper model path", text: $modelPath)
                Text("Recommended model: ggml-large-v3-turbo-q5_0.bin").font(.caption).foregroundStyle(.secondary)
            }
            Section("Privacy") {
                LabeledContent("Recording location", value: MeetingStore.rootURL.path)
                Text("Leetim never starts a recording without confirmation and keeps recordings local by default.")
                    .font(.caption).foregroundStyle(.secondary)
            }
        }.padding(20)
    }
}
