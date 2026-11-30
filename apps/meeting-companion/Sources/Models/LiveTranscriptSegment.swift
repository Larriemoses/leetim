import Foundation

enum LiveTranscriptState: String, Codable, Sendable {
    case provisional
    case confirmed
    case corrected
}

struct LiveTranscriptSegment: Identifiable, Codable, Equatable, Sendable {
    let id: UUID
    var text: String
    var speaker: String?
    var startedAt: TimeInterval
    var endedAt: TimeInterval?
    var state: LiveTranscriptState

    init(
        id: UUID = UUID(),
        text: String,
        speaker: String? = nil,
        startedAt: TimeInterval,
        endedAt: TimeInterval? = nil,
        state: LiveTranscriptState = .provisional
    ) {
        self.id = id
        self.text = text
        self.speaker = speaker
        self.startedAt = startedAt
        self.endedAt = endedAt
        self.state = state
    }
}
