import Foundation

enum TranscriptionEngineChoice: String, CaseIterable, Identifiable, Sendable {
    case automatic
    case parakeet
    case whisper

    var id: String { rawValue }

    var title: String {
        switch self {
        case .automatic: "Automatic"
        case .parakeet: "Parakeet · Apple Silicon"
        case .whisper: "Whisper · multilingual fallback"
        }
    }

    var detail: String {
        switch self {
        case .automatic: "Prefer Parakeet on Apple Silicon and fall back to Whisper if needed."
        case .parakeet: "Fast local English transcription using NVIDIA Parakeet v3 through Core ML."
        case .whisper: "Use the selected whisper.cpp model for multilingual and code-switched audio."
        }
    }

    static var selected: TranscriptionEngineChoice {
        let raw = UserDefaults.standard.string(forKey: "transcriptionEngine") ?? automatic.rawValue
        return TranscriptionEngineChoice(rawValue: raw) ?? .automatic
    }
}

struct TranscriptionResult: Sendable {
    var text: String
    var segments: [TranscriptSegment]
    var engineName: String
    var processingTime: TimeInterval
    var confidence: Float?
}

actor TranscriptionCoordinator {
    private let whisper = WhisperTranscriber()
    private let parakeet = ParakeetTranscriber()
    private let diarizer = SpeakerDiarizer()

    func prepareParakeet() async throws {
        try await parakeet.prepare()
    }

    func transcribeStructured(audioURL: URL) async throws -> TranscriptionResult {
        let result: TranscriptionResult = switch TranscriptionEngineChoice.selected {
        case .whisper:
            try await whisper.transcribeStructured(audioURL: audioURL)
        case .parakeet:
            try await parakeet.transcribeStructured(audioURL: audioURL)
        case .automatic:
            try await automaticTranscription(audioURL: audioURL)
        }
        let systemAudio = audioURL.deletingLastPathComponent().appending(path: "system-audio.m4a")
        let labelled = await diarizer.label(result.segments, systemAudioURL: systemAudio)
        var enriched = result
        enriched.segments = labelled
        enriched.text = WhisperTranscriber.render(labelled)
        return enriched
    }

    private func automaticTranscription(audioURL: URL) async throws -> TranscriptionResult {
        do {
            return try await parakeet.transcribeStructured(audioURL: audioURL)
        } catch {
            guard WhisperInstallation.isReady else { throw error }
            return try await whisper.transcribeStructured(audioURL: audioURL)
        }
    }
}
