import Foundation

#if canImport(FoundationModels)
import FoundationModels
#endif

struct MeetingSummarizer: Sendable {
    enum SummaryError: LocalizedError {
        case unavailable(String)
        case emptyTranscript
        case invalidResponse

        var errorDescription: String? {
            switch self {
            case .unavailable(let reason): reason
            case .emptyTranscript: "This meeting does not have a transcript to summarize."
            case .invalidResponse: "The on-device model returned an unreadable summary. Try again."
            }
        }
    }

    func summarize(_ meeting: MeetingRecord) async throws -> MeetingInsights {
        let transcript = meeting.transcript.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !transcript.isEmpty else { throw SummaryError.emptyTranscript }
        #if canImport(FoundationModels)
        if #available(macOS 26.0, *) {
            return try await summarizeOnDevice(meeting, transcript: transcript)
        }
        #endif
        throw SummaryError.unavailable("Meeting summaries require macOS 26 or later with Apple Intelligence.")
    }

    #if canImport(FoundationModels)
    @available(macOS 26.0, *)
    private func summarizeOnDevice(_ meeting: MeetingRecord, transcript: String) async throws -> MeetingInsights {
        let model = SystemLanguageModel.default
        guard model.isAvailable else {
            throw SummaryError.unavailable(Self.availabilityMessage(model.availability))
        }
        let session = LanguageModelSession(instructions: """
            You prepare factual meeting briefs. Use only information explicitly present in the transcript.
            Never invent names, decisions, deadlines or action items. Return valid JSON and no markdown.
            """)
        let prompt = """
            Summarize this meeting as JSON with exactly these keys:
            {"overview":"2-4 concise sentences","topics":["topic"],"decisions":["decision"],"actionItems":["owner and task if stated"]}
            Use empty arrays when the transcript contains no explicit decision or action item.

            Meeting title: \(meeting.title)
            Recorded: \(meeting.startedAt.formatted(date: .long, time: .shortened))
            Duration: \(Self.durationText(meeting.duration))

            Transcript:
            \(Self.contextSample(transcript))
            """
        let response = try await session.respond(to: prompt)
        guard let data = Self.jsonData(from: response.content) else { throw SummaryError.invalidResponse }
        struct Payload: Decodable {
            var overview: String
            var topics: [String]
            var decisions: [String]
            var actionItems: [String]
        }
        guard let payload = try? JSONDecoder().decode(Payload.self, from: data) else {
            throw SummaryError.invalidResponse
        }
        return MeetingInsights(
            overview: payload.overview,
            topics: payload.topics,
            decisions: payload.decisions,
            actionItems: payload.actionItems,
            generatedAt: Date(),
            provider: "Apple Intelligence · on device"
        )
    }

    @available(macOS 26.0, *)
    private static func availabilityMessage(_ availability: SystemLanguageModel.Availability) -> String {
        switch availability {
        case .available:
            return "Apple Intelligence is ready."
        case .unavailable(.deviceNotEligible):
            return "This Mac is not eligible for Apple Intelligence meeting summaries."
        case .unavailable(.appleIntelligenceNotEnabled):
            return "Turn on Apple Intelligence in System Settings to generate private meeting summaries."
        case .unavailable(.modelNotReady):
            return "Apple Intelligence is still downloading or preparing its on-device model. Try again later."
        case .unavailable:
            return "Apple Intelligence is currently unavailable on this Mac."
        @unknown default:
            return "Apple Intelligence is currently unavailable on this Mac."
        }
    }
    #endif

    private static func contextSample(_ transcript: String, limit: Int = 22_000) -> String {
        guard transcript.count > limit else { return transcript }
        let half = limit / 2
        return String(transcript.prefix(half)) + "\n\n[Middle shortened for on-device context]\n\n" + String(transcript.suffix(half))
    }

    private static func durationText(_ duration: TimeInterval) -> String {
        let seconds = Int(duration)
        if seconds >= 3_600 { return "\(seconds / 3_600)h \((seconds % 3_600) / 60)m" }
        return "\(max(1, seconds / 60))m"
    }

    private static func jsonData(from text: String) -> Data? {
        guard let start = text.firstIndex(of: "{"), let end = text.lastIndex(of: "}"), start <= end else { return nil }
        return String(text[start...end]).data(using: .utf8)
    }
}
