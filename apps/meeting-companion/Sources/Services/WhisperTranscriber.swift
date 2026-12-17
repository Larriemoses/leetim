import Foundation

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
        let startedAt = Date()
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
        let rawText = Self.render(segments)
        try rawText.write(
            to: folder.appending(path: "transcript.raw.txt"),
            atomically: true,
            encoding: .utf8
        )
        segments = Self.removingCrossTrackEchoes(from: segments)
        segments = Self.removingHallucinatedRepetitions(from: segments)
        Self.markOverlaps(in: &segments)
        let text = Self.render(segments)
        try text.write(toFile: Self.outputPrefix(for: audioURL) + ".txt", atomically: true, encoding: .utf8)
        return TranscriptionResult(
            text: text,
            segments: segments,
            engineName: Self.modelName,
            processingTime: Date().timeIntervalSince(startedAt),
            confidence: nil
        )
    }

    static func render(_ segments: [TranscriptSegment]) -> String {
        segments.map { segment in
            let overlap = segment.overlapsAnotherSpeaker ? " · overlap/interruption" : ""
            return "[\(segment.timestamp)] \(segment.speaker.displayName)\(overlap)\n\(segment.text)"
        }.joined(separator: "\n\n")
    }

    private func transcribeTrack(_ audioURL: URL, speaker: TranscriptSpeaker, binary: URL, model: URL) async throws -> [TranscriptSegment] {
        let wavURL = audioURL.deletingPathExtension().appendingPathExtension("wav")
        try await run(
            "/usr/bin/afconvert",
            ["-f", "WAVE", "-d", "LEI16@16000", "-c", "1", audioURL.path, wavURL.path],
            failure: TranscriptionError.conversionFailed
        )
        let outputPrefix = audioURL.deletingPathExtension().path + "-transcript"
        var arguments = [
            "-m", model.path, "-f", wavURL.path, "-l", TranscriptionContext.language(),
            "-ojf", "-of", outputPrefix, "-np",
            "--suppress-nst",
            "--entropy-thold", "2.20", "--logprob-thold", "-0.80",
            "--no-speech-thold", "0.60",
        ]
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
            let overlap = max(0, min(segments[index].endMilliseconds, segments[previous].endMilliseconds)
                - max(segments[index].startMilliseconds, segments[previous].startMilliseconds))
            let shorterDuration = max(1, min(
                segments[index].endMilliseconds - segments[index].startMilliseconds,
                segments[previous].endMilliseconds - segments[previous].startMilliseconds
            ))
            if segments[index].speaker != segments[previous].speaker,
               overlap >= 350,
               Double(overlap) / Double(shorterDuration) >= 0.20,
               wordContainmentSimilarity(segments[index].text, segments[previous].text) < 0.55 {
                segments[index].overlapsAnotherSpeaker = true
                segments[previous].overlapsAnotherSpeaker = true
            }
        }
    }

    static func removingCrossTrackEchoes(from segments: [TranscriptSegment]) -> [TranscriptSegment] {
        let meetingSegments = segments.filter { $0.speaker == .meeting }
        return segments.filter { candidate in
            guard candidate.speaker == .you else { return true }
            let nearbyMeeting = meetingSegments.filter {
                $0.endMilliseconds >= candidate.startMilliseconds - 1_500
                    && $0.startMilliseconds <= candidate.endMilliseconds + 1_500
            }
            guard !nearbyMeeting.isEmpty else { return true }
            let combined = nearbyMeeting.map(\.text).joined(separator: " ")
            let matchesIndividual = nearbyMeeting.contains { meeting in
                temporalOverlapRatio(candidate, meeting) >= 0.25
                    && wordContainmentSimilarity(candidate.text, meeting.text) >= 0.62
            }
            let matchesCombined = wordContainmentSimilarity(candidate.text, combined) >= 0.72
            return !(matchesIndividual || matchesCombined)
        }
    }

    /// Whisper can repeat a short phrase indefinitely when speech fades into noise.
    /// Keep the first nearby occurrence while preserving legitimate repetitions that
    /// are separated in time or spoken by another source.
    static func removingHallucinatedRepetitions(from segments: [TranscriptSegment]) -> [TranscriptSegment] {
        var accepted: [TranscriptSegment] = []
        var recentOccurrences: [TranscriptSpeaker: [String: [Int]]] = [:]
        for segment in segments {
            let cleaned = collapsingRepeatedPhrase(in: segment.text)
            guard !cleaned.isEmpty else { continue }
            var candidate = segment
            candidate.text = cleaned
            candidate.fillerWords = detectFillers(in: cleaned)
            let key = normalized(cleaned)
            let wordCount = words(in: cleaned).count

            if let previous = accepted.last(where: { $0.speaker == candidate.speaker }),
               candidate.startMilliseconds - previous.endMilliseconds <= 60_000,
               normalized(previous.text) == key,
               wordCount >= 4 {
                continue
            }
            var speakerOccurrences = recentOccurrences[candidate.speaker, default: [:]]
            var times = speakerOccurrences[key, default: []]
                .filter { candidate.startMilliseconds - $0 <= 12_000 }
            if wordCount <= 3, times.count >= 2 { continue }
            times.append(candidate.startMilliseconds)
            speakerOccurrences[key] = times
            recentOccurrences[candidate.speaker] = speakerOccurrences
            accepted.append(candidate)
        }
        return accepted
    }

    private static func collapsingRepeatedPhrase(in text: String) -> String {
        let clauses = text
            .split(separator: ",", omittingEmptySubsequences: true)
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
        guard clauses.count >= 3 else { return text.trimmingCharacters(in: .whitespacesAndNewlines) }
        var result: [String] = []
        var previous = ""
        var repeatCount = 0
        for clause in clauses {
            let key = normalized(clause)
            if key == previous {
                repeatCount += 1
                if repeatCount >= 2 { continue }
            } else {
                previous = key
                repeatCount = 0
            }
            result.append(clause)
        }
        return result.joined(separator: ", ")
    }

    private static func normalized(_ text: String) -> String {
        words(in: text).joined(separator: " ")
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
