import Foundation

struct WhisperInstallation: Sendable {
    static let modelFilename = "ggml-large-v3-turbo-q5_0.bin"

    static var modelsDirectoryURL: URL {
        FileManager.default.homeDirectoryForCurrentUser
            .appending(path: "Library/Application Support/Leetim/Models")
    }

    static var defaultModelURL: URL {
        modelsDirectoryURL.appending(path: modelFilename)
    }

    static var binaryURL: URL? {
        let configured = UserDefaults.standard.string(forKey: "whisperBinaryPath") ?? ""
        let candidates = [configured, "/opt/homebrew/bin/whisper-cli", "/usr/local/bin/whisper-cli"]
            .filter { !$0.isEmpty }
        return candidates
            .map { URL(fileURLWithPath: $0) }
            .first { FileManager.default.isExecutableFile(atPath: $0.path) }
    }

    static var modelURL: URL? {
        let configured = UserDefaults.standard.string(forKey: "whisperModelPath") ?? ""
        let candidates = [configured, defaultModelURL.path].filter { !$0.isEmpty }
        return candidates
            .map { URL(fileURLWithPath: $0) }
            .first { FileManager.default.fileExists(atPath: $0.path) }
    }

    static var isReady: Bool { binaryURL != nil && modelURL != nil }

    static var installedModelURLs: [URL] {
        let urls = (try? FileManager.default.contentsOfDirectory(
            at: modelsDirectoryURL,
            includingPropertiesForKeys: [.fileSizeKey],
            options: [.skipsHiddenFiles]
        )) ?? []
        return urls
            .filter { $0.pathExtension.lowercased() == "bin" }
            .sorted { $0.lastPathComponent.localizedStandardCompare($1.lastPathComponent) == .orderedAscending }
    }

    static var activeModelName: String {
        modelURL?.deletingPathExtension().lastPathComponent ?? "No model selected"
    }
}
