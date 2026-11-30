import Foundation

struct WhisperTranscriber: Sendable {
    static let modelName = "large-v3-turbo-q5_0"

    enum TranscriptionError: LocalizedError {
        case binaryMissing
        case modelMissing
        case conversionFailed(String)
        case transcriptionFailed(String)

        var errorDescription: String? {
            switch self {
            case .binaryMissing: "Choose a whisper-cli executable in Settings."
            case .modelMissing: "Choose a Whisper model file in Settings."
            case .conversionFailed(let detail): "Audio conversion failed: \(detail)"
            case .transcriptionFailed(let detail): "Transcription failed: \(detail)"
            }
        }
    }

    func transcribe(audioURL: URL) async throws -> String {
        let defaults = UserDefaults.standard
        let binary = URL(fileURLWithPath: defaults.string(forKey: "whisperBinaryPath") ?? "")
        let model = URL(fileURLWithPath: defaults.string(forKey: "whisperModelPath") ?? "")
        guard FileManager.default.isExecutableFile(atPath: binary.path) else { throw TranscriptionError.binaryMissing }
        guard FileManager.default.fileExists(atPath: model.path) else { throw TranscriptionError.modelMissing }

        let wavURL = audioURL.deletingPathExtension().appendingPathExtension("wav")
        try await run("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI16@16000", "-c", "1", audioURL.path, wavURL.path], failure: TranscriptionError.conversionFailed)
        let outputPrefix = audioURL.deletingPathExtension().appending(path: "transcript").path
        try await run(binary.path, ["-m", model.path, "-f", wavURL.path, "-otxt", "-of", outputPrefix, "-pp"], failure: TranscriptionError.transcriptionFailed)
        return try String(contentsOfFile: outputPrefix + ".txt", encoding: .utf8).trimmingCharacters(in: .whitespacesAndNewlines)
    }

    private func run(_ executable: String, _ arguments: [String], failure: (String) -> Error) async throws {
        let process = Process(); let errorPipe = Pipe()
        process.executableURL = URL(fileURLWithPath: executable); process.arguments = arguments; process.standardError = errorPipe
        try process.run()
        await withCheckedContinuation { continuation in
            process.terminationHandler = { _ in continuation.resume() }
        }
        guard process.terminationStatus == 0 else {
            let detail = String(data: errorPipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? "Unknown error"
            throw failure(detail)
        }
    }
}
