import Foundation

struct WhisperTranscriber: Sendable {
    static let modelName = "large-v3-turbo-q5_0"

    enum TranscriptionError: LocalizedError {
        case binaryMissing
        case modelMissing
        case audioPreparationFailed(String)
        case conversionFailed(String)
        case transcriptionFailed(String)

        var errorDescription: String? {
            switch self {
            case .binaryMissing: "Choose a whisper-cli executable in Settings."
            case .modelMissing: "Choose a Whisper model file in Settings."
            case .audioPreparationFailed(let detail): "Preparing microphone and system audio failed: \(detail)"
            case .conversionFailed(let detail): "Audio conversion failed: \(detail)"
            case .transcriptionFailed(let detail): "Transcription failed: \(detail)"
            }
        }
    }

    static func outputPrefix(for audioURL: URL) -> String {
        audioURL.deletingLastPathComponent().appending(path: "transcript").path
    }

    func transcribe(audioURL: URL) async throws -> String {
        guard let binary = WhisperInstallation.binaryURL else { throw TranscriptionError.binaryMissing }
        guard let model = WhisperInstallation.modelURL else { throw TranscriptionError.modelMissing }

        let preparedAudio: URL
        do {
            preparedAudio = try await AudioMixer.prepareMeetingAudio(from: audioURL)
        } catch {
            throw TranscriptionError.audioPreparationFailed(error.localizedDescription)
        }

        let wavURL = preparedAudio.deletingPathExtension().appendingPathExtension("wav")
        try await run("/usr/bin/afconvert", ["-f", "WAVE", "-d", "LEI16@16000", "-c", "1", preparedAudio.path, wavURL.path], failure: TranscriptionError.conversionFailed)
        let outputPrefix = Self.outputPrefix(for: audioURL)
        try await run(binary.path, ["-m", model.path, "-f", wavURL.path, "-l", "auto", "-otxt", "-of", outputPrefix, "-np"], failure: TranscriptionError.transcriptionFailed)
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
