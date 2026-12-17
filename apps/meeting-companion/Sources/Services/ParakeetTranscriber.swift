import FluidAudio
import Foundation

actor ParakeetTranscriber {
    static let modelName = "nvidia-parakeet-tdt-0.6b-v3-coreml"
    private static let meaningfulTrackBytes: Int64 = 8_192
    private var loadedModels: AsrModels?

    static var isReady: Bool {
        AsrModels.modelsExist(
            at: AsrModels.defaultCacheDirectory(for: .v3),
            version: .v3
        )
    }

    enum TranscriptionError: LocalizedError {
        case unsupportedPlatform
        case noUsableAudio

        var errorDescription: String? {
            switch self {
            case .unsupportedPlatform: "Parakeet requires an Apple Silicon Mac. Choose Whisper in Settings on this computer."
            case .noUsableAudio: "No meaningful microphone or meeting audio was captured."
            }
        }
    }

    func transcribeStructured(audioURL: URL) async throws -> TranscriptionResult {
        #if !arch(arm64)
        throw TranscriptionError.unsupportedPlatform
        #else
        let startedAt = Date()
        let folder = audioURL.deletingLastPathComponent()
        let candidates: [(URL, TranscriptSpeaker)] = [
            (folder.appending(path: "microphone-audio.m4a"), .you),
            (folder.appending(path: "system-audio.m4a"), .meeting),
        ]
        let tracks = candidates.filter { fileSize(at: $0.0) >= Self.meaningfulTrackBytes }
        guard !tracks.isEmpty else { throw TranscriptionError.noUsableAudio }

        let models = try await models()
        var segments: [TranscriptSegment] = []
        var confidences: [Float] = []
        for (trackURL, speaker) in tracks {
            let manager = AsrManager(models: models)
            let vocabulary = TranscriptionContext.terms().map { CustomVocabularyTerm(text: $0) }
            if !vocabulary.isEmpty { await manager.setCustomVocabulary(vocabulary) }
            var decoderState = TdtDecoderState.make(decoderLayers: await manager.decoderLayerCount)
            let result = try await manager.transcribe(trackURL, decoderState: &decoderState)
            confidences.append(result.confidence)
            segments += Self.segments(from: result, speaker: speaker)
        }

        segments.sort {
            $0.startMilliseconds == $1.startMilliseconds
                ? $0.speaker.rawValue < $1.speaker.rawValue
                : $0.startMilliseconds < $1.startMilliseconds
        }
        let rawText = WhisperTranscriber.render(segments)
        try rawText.write(to: folder.appending(path: "transcript.raw.txt"), atomically: true, encoding: .utf8)
        segments = WhisperTranscriber.removingCrossTrackEchoes(from: segments)
        segments = WhisperTranscriber.removingHallucinatedRepetitions(from: segments)
        WhisperTranscriber.markOverlaps(in: &segments)
        let text = WhisperTranscriber.render(segments)
        try text.write(to: folder.appending(path: "transcript.txt"), atomically: true, encoding: .utf8)
        let confidence = confidences.isEmpty ? nil : confidences.reduce(0, +) / Float(confidences.count)
        return TranscriptionResult(
            text: text,
            segments: segments,
            engineName: Self.modelName,
            processingTime: Date().timeIntervalSince(startedAt),
            confidence: confidence
        )
        #endif
    }

    func prepare() async throws {
        _ = try await models()
    }

    private func models() async throws -> AsrModels {
        if let loadedModels { return loadedModels }
        let downloaded = try await AsrModels.downloadAndLoad(version: .v3)
        loadedModels = downloaded
        return downloaded
    }

    private static func segments(from result: ASRResult, speaker: TranscriptSpeaker) -> [TranscriptSegment] {
        guard let tokenTimings = result.tokenTimings, !tokenTimings.isEmpty else {
            let clean = result.text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !clean.isEmpty else { return [] }
            return [TranscriptSegment(
                speaker: speaker,
                startMilliseconds: 0,
                endMilliseconds: Int(result.duration * 1_000),
                text: clean,
                fillerWords: WhisperTranscriber.detectFillers(in: clean),
                overlapsAnotherSpeaker: false
            )]
        }

        let words = buildWordTimings(from: tokenTimings)
        var output: [TranscriptSegment] = []
        var group: [WordTiming] = []

        func flush() {
            guard let first = group.first, let last = group.last else { return }
            let text = group.map(\.word).joined(separator: " ")
                .trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { group.removeAll(); return }
            output.append(TranscriptSegment(
                speaker: speaker,
                startMilliseconds: Int(first.startTime * 1_000),
                endMilliseconds: Int(last.endTime * 1_000),
                text: text,
                fillerWords: WhisperTranscriber.detectFillers(in: text),
                overlapsAnotherSpeaker: false
            ))
            group.removeAll()
        }

        for word in words {
            if let previous = group.last, word.startTime - previous.endTime > 1.2 { flush() }
            group.append(word)
            let duration = word.endTime - (group.first?.startTime ?? word.startTime)
            if word.word.last.map({ ".!?".contains($0) }) == true || duration >= 12 { flush() }
        }
        flush()
        return output
    }

    private func fileSize(at url: URL) -> Int64 {
        guard FileManager.default.fileExists(atPath: url.path) else { return 0 }
        return Int64((try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
    }
}
