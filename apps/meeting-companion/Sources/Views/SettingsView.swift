import AppKit
import SwiftUI

struct SettingsView: View {
    @EnvironmentObject private var app: AppModel
    @AppStorage("whisperBinaryPath") private var binaryPath = ""
    @AppStorage("whisperModelPath") private var modelPath = ""
    @AppStorage("transcriptionEngine") private var transcriptionEngine = TranscriptionEngineChoice.automatic.rawValue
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
                Picker("Engine", selection: $transcriptionEngine) {
                    ForEach(TranscriptionEngineChoice.allCases) { engine in
                        Text(engine.title).tag(engine.rawValue)
                    }
                }
                if let engine = TranscriptionEngineChoice(rawValue: transcriptionEngine) {
                    Text(engine.detail).font(.caption).foregroundStyle(.secondary)
                }
                if transcriptionEngine != TranscriptionEngineChoice.whisper.rawValue {
                    LabeledContent("Parakeet model") {
                        Label(
                            ParakeetTranscriber.isReady ? "Ready" : "Download required",
                            systemImage: ParakeetTranscriber.isReady ? "checkmark.circle.fill" : "arrow.down.circle"
                        )
                        .foregroundStyle(ParakeetTranscriber.isReady ? .green : .orange)
                    }
                    if !ParakeetTranscriber.isReady {
                        Button {
                            app.prepareParakeet()
                        } label: {
                            if app.isPreparingParakeet {
                                HStack { ProgressView().controlSize(.small); Text("Downloading Parakeet…") }
                            } else {
                                Label("Download Parakeet", systemImage: "arrow.down.circle")
                            }
                        }
                        .disabled(app.isPreparingParakeet)
                    }
                    if let error = app.parakeetPreparationError {
                        Text(error).font(.caption).foregroundStyle(.red)
                    }
                    Text("The Parakeet model downloads on first use, stays on this Mac, and runs through Apple Silicon. Automatic mode falls back to Whisper if Parakeet cannot complete the transcription.")
                        .font(.caption).foregroundStyle(.secondary)
                }
            }
            if transcriptionEngine == TranscriptionEngineChoice.whisper.rawValue {
                Section("Whisper model") { whisperConfiguration }
            } else if transcriptionEngine == TranscriptionEngineChoice.automatic.rawValue {
                Section("Optional fallback") {
                    DisclosureGroup("Configure Whisper fallback") { whisperConfiguration }
                }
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

    @ViewBuilder private var whisperConfiguration: some View {
                LabeledContent("Status") {
                    Label(
                        WhisperInstallation.isReady ? "Ready" : "Setup required",
                        systemImage: WhisperInstallation.isReady ? "checkmark.circle.fill" : "exclamationmark.triangle.fill"
                    )
                    .foregroundStyle(WhisperInstallation.isReady ? .green : .orange)
                }
                LabeledContent("Active model") {
                    Text(WhisperInstallation.activeModelName)
                        .fontWeight(.semibold)
                        .textSelection(.enabled)
                }
                Picker("Installed models", selection: modelSelection) {
                    Text("Automatic · Turbo Q5").tag("")
                    ForEach(WhisperInstallation.installedModelURLs, id: \.path) { url in
                        Text(modelLabel(for: url)).tag(url.path)
                    }
                }
                HStack {
                    Button("Choose model…") { chooseModel() }
                    Button("Open Models folder") { openModelsFolder() }
                    if !modelPath.isEmpty {
                        Button("Use automatic model") { modelPath = "" }
                    }
                }
                DisclosureGroup("Advanced paths") {
                    TextField("whisper-cli path", text: $binaryPath)
                    TextField("Whisper model path", text: $modelPath)
                }
                Text("Choose any whisper.cpp .bin model. Leetim uses it when Whisper is selected or Automatic mode needs a fallback.")
                    .font(.caption).foregroundStyle(.secondary)
    }

    private var modelSelection: Binding<String> {
        Binding(
            get: { modelPath },
            set: { modelPath = $0 }
        )
    }

    private func modelLabel(for url: URL) -> String {
        let name = url.deletingPathExtension().lastPathComponent
            .replacingOccurrences(of: "ggml-", with: "")
        let bytes = (try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0
        let size = ByteCountFormatter.string(fromByteCount: Int64(bytes), countStyle: .file)
        return "\(name) · \(size)"
    }

    private func chooseModel() {
        let panel = NSOpenPanel()
        panel.title = "Choose a Whisper model"
        panel.prompt = "Use Model"
        panel.directoryURL = WhisperInstallation.modelsDirectoryURL
        panel.allowedContentTypes = [.data]
        panel.allowsMultipleSelection = false
        panel.canChooseDirectories = false
        guard panel.runModal() == .OK, let url = panel.url else { return }
        modelPath = url.path
    }

    private func openModelsFolder() {
        try? FileManager.default.createDirectory(
            at: WhisperInstallation.modelsDirectoryURL,
            withIntermediateDirectories: true
        )
        NSWorkspace.shared.open(WhisperInstallation.modelsDirectoryURL)
    }
}
