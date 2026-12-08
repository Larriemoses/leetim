import Foundation

struct TranscriptionResult: Sendable {
    var text: String
    var segments: [TranscriptSegment]
}

struct WhisperTranscriber: Sendable {
    static let modelName = "large-v3-turbo-q5_0"
    private static let meaningfulTrackBytes: Int64 = 8_192

    enum TranscriptionError: LocalizedError {
        case binaryMissing
        case modelMissing
        case noUsableAudio
        case conversionFailed(String)
        case transcriptionFailed(String)

        var errorDescription: String? {
            switch self {
            case .binaryMissing: "Choose a whisper-cli executable in Settings."
            case .modelMissing: "Choose a Whisper model file in Settings."
            case .noUsableAudio: "No meaningful microphone or meeting audio was captured."
            case .conversionFailed(let detail): "Audio conversion failed: \(detail)"
            case .transcriptionFailed(let detail): "Transcription failed: \(detail)"
            }
        }
    }

    private struct WhisperJSON: Decodable {
        struct Item: Decodable {
            struct Offsets: Decodable { let from: Int; let to: Int }
            let offsets: Offsets
            let text: String
        }
        let transcription: [Item]
    }

    static func outputPrefix(for audioURL: URL) -> String {
        audioURL.deletingLastPathComponent().appending(path: "transcript").path
    }

    func transcribe(audioURL: URL) async throws -> String {
        try await transcribeStructured(audioURL: audioURL).text
    }

    func transcribeStructured(audioURL: URL) async throws -> TranscriptionResult {
        guard let binary = WhisperInstallation.binaryURL else { throw TranscriptionError.binaryMissing }
        guard let model = WhisperInstallation.modelURL else { throw TranscriptionError.modelMissing }
        let folder = audioURL.deletingLastPathComponent()
        let candidates: [(URL, TranscriptSpeaker)] = [
            (folder.appending(path: "microphone-audio.m4a"), .you),
            (folder.appending(path: "system-audio.m4a"), .meeting),
        ]
        let tracks = candidates.filter { fileSize(at: $0.0) >= Self.meaningfulTrackBytes }
        guard !tracks.isEmpty else { throw TranscriptionError.noUsableAudio }

        var segments: [TranscriptSegment] = []
        for (trackURL, speaker) in tracks {
            segments += try await transcribeTrack(trackURL, speaker: speaker, binary: binary, model: model)
        }
        segments.sort {
            $0.startMilliseconds == $1.startMilliseconds
                ? $0.speaker.rawValue < $1.speaker.rawValue
                : $0.startMilliseconds < $1.startMilliseconds
        }
        segments = Self.removingCrossTrackEchoes(from: segments)
        Self.markOverlaps(in: &segments)
        let text = segments.map { segment in
            let overlap = segment.overlapsAnotherSpeaker ? " · overlap/interruption" : ""
            return "[\(segment.timestamp)] \(segment.speaker.displayName)\(overlap)\n\(segment.text)"
        }.joined(separator: "\n\n")
        try text.write(toFile: Self.outputPrefix(for: audioURL) + ".txt", atomically: true, encoding: .utf8)
        return TranscriptionResult(text: text, segments: segments)
    }

    private func transcribeTrack(_ audioURL: URL, speaker: TranscriptSpeaker, binary: URL, model: URL) async throws -> [TranscriptSegment] {
        let wavURL = audioURL.deletingPathExtension().appendingPathExtension("wav")
        try await run(
            "/usr/bin/afconvert",
            ["-f", "WAVE", "-d", "LEI16@16000", "-c", "1", audioURL.path, wavURL.path],
            failure: TranscriptionError.conversionFailed
        )
        let outputPrefix = audioURL.deletingPathExtension().path + "-transcript"
        var arguments = ["-m", model.path, "-f", wavURL.path, "-l", "auto", "-ojf", "-of", outputPrefix, "-np"]
        if let contextPrompt = TranscriptionContext.prompt() { arguments += ["--prompt", contextPrompt] }
        try await run(binary.path, arguments, failure: TranscriptionError.transcriptionFailed)
        let data = try Data(contentsOf: URL(fileURLWithPath: outputPrefix + ".json"))
        let decoded = try JSONDecoder().decode(WhisperJSON.self, from: data)
        return decoded.transcription.compactMap { item in
            let text = item.text.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !text.isEmpty else { return nil }
            return TranscriptSegment(
                speaker: speaker,
                startMilliseconds: item.offsets.from,
                endMilliseconds: item.offsets.to,
                text: text,
                fillerWords: Self.detectFillers(in: text),
                overlapsAnotherSpeaker: false
            )
        }
    }

    static func detectFillers(in text: String) -> [String] {
        let lower = text.lowercased()
        return ["um", "uh", "erm", "hmm", "you know"].filter { filler in
            lower.range(of: "\\b\(NSRegularExpression.escapedPattern(for: filler))\\b", options: .regularExpression) != nil
        }
    }

    static func markOverlaps(in segments: inout [TranscriptSegment]) {
        guard segments.count > 1 else { return }
        for index in 1..<segments.count {
            let previous = index - 1
            if segments[index].speaker != segments[previous].speaker,
               segments[index].startMilliseconds < segments[previous].endMilliseconds {
                segments[index].overlapsAnotherSpeaker = true
                segments[previous].overlapsAnotherSpeaker = true
            }
        }
    }

    static func removingCrossTrackEchoes(from segments: [TranscriptSegment]) -> [TranscriptSegment] {
        let meetingSegments = segments.filter { $0.speaker == .meeting }
        return segments.filter { candidate in
            guard candidate.speaker == .you else { return true }
            return !meetingSegments.contains { meeting in
                temporalOverlapRatio(candidate, meeting) >= 0.45
                    && wordContainmentSimilarity(candidate.text, meeting.text) >= 0.72
            }
        }
    }

    private static func temporalOverlapRatio(_ first: TranscriptSegment, _ second: TranscriptSegment) -> Double {
        let overlap = max(0, min(first.endMilliseconds, second.endMilliseconds) - max(first.startMilliseconds, second.startMilliseconds))
        let shorter = max(1, min(first.endMilliseconds - first.startMilliseconds, second.endMilliseconds - second.startMilliseconds))
        return Double(overlap) / Double(shorter)
    }

    private static func wordContainmentSimilarity(_ first: String, _ second: String) -> Double {
        let firstWords = Set(words(in: first))
        let secondWords = Set(words(in: second))
        guard !firstWords.isEmpty, !secondWords.isEmpty else { return 0 }
        let shared = firstWords.intersection(secondWords).count
        return Double(shared) / Double(min(firstWords.count, secondWords.count))
    }

    private static func words(in text: String) -> [String] {
        text.lowercased()
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { $0.count > 1 }
    }

    private func fileSize(at url: URL) -> Int64 {
        guard FileManager.default.fileExists(atPath: url.path) else { return 0 }
        return Int64((try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0)
    }

    private func run(_ executable: String, _ arguments: [String], failure: (String) -> Error) async throws {
        let process = Process(); let errorPipe = Pipe()
        process.executableURL = URL(fileURLWithPath: executable); process.arguments = arguments; process.standardError = errorPipe
        try process.run()
        await withCheckedContinuation { continuation in process.terminationHandler = { _ in continuation.resume() } }
        guard process.terminationStatus == 0 else {
            let detail = String(data: errorPipe.fileHandleForReading.readDataToEndOfFile(), encoding: .utf8) ?? "Unknown error"
            throw failure(detail)
        }
    }
}
