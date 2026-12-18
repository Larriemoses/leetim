import FluidAudio
import Foundation

actor SpeakerDiarizer {
    func label(_ transcript: [TranscriptSegment], systemAudioURL: URL) async -> [TranscriptSegment] {
        guard FileManager.default.fileExists(atPath: systemAudioURL.path) else { return transcript }
        do {
            var config = OfflineDiarizerConfig()
            config.exclusiveSegments = false
            let diarizer = OfflineDiarizerManager(config: config)
            try await diarizer.prepareModels()
            let result = try await diarizer.process(systemAudioURL)
            return Self.assign(result.segments, to: transcript)
        } catch {
            // Diarization improves attribution, but must never make transcription fail.
            return transcript
        }
    }

    static func assign(_ voices: [TimedSpeakerSegment], to transcript: [TranscriptSegment]) -> [TranscriptSegment] {
        let identifiers = Array(Set(voices.map(\.speakerId))).sorted()
        let names = Dictionary(uniqueKeysWithValues: identifiers.enumerated().map { index, id in
            (id, "Speaker \(index + 1)")
        })
        return transcript.map { segment in
            guard segment.speaker == .meeting else {
                var copy = segment
                copy.speakerLabel = segment.speaker == .you ? "You" : segment.speakerLabel
                return copy
            }
            let start = Double(segment.startMilliseconds) / 1_000
            let end = Double(segment.endMilliseconds) / 1_000
            let best = voices.max { left, right in
                overlap(start, end, Double(left.startTimeSeconds), Double(left.endTimeSeconds))
                    < overlap(start, end, Double(right.startTimeSeconds), Double(right.endTimeSeconds))
            }
            var copy = segment
            if let best, overlap(start, end, Double(best.startTimeSeconds), Double(best.endTimeSeconds)) > 0 {
                copy.speakerLabel = names[best.speakerId]
            }
            return copy
        }
    }

    private static func overlap(_ aStart: Double, _ aEnd: Double, _ bStart: Double, _ bEnd: Double) -> Double {
        max(0, min(aEnd, bEnd) - max(aStart, bStart))
    }
}
