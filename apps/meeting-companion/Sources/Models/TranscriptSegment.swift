import Foundation

enum TranscriptSpeaker: String, Codable, Hashable, Sendable {
    case you
    case meeting
    case unknown

    var displayName: String {
        switch self {
        case .you: "You"
        case .meeting: "Meeting audio"
        case .unknown: "Speaker"
        }
    }
}

struct TranscriptSegment: Identifiable, Codable, Hashable, Sendable {
    var id: UUID = UUID()
    var speaker: TranscriptSpeaker
    var startMilliseconds: Int
    var endMilliseconds: Int
    var text: String
    var fillerWords: [String]
    var overlapsAnotherSpeaker: Bool
    var speakerLabel: String? = nil

    var displaySpeaker: String {
        speakerLabel ?? speaker.displayName
    }

    var timestamp: String {
        let totalSeconds = startMilliseconds / 1_000
        return String(format: "%02d:%02d", totalSeconds / 60, totalSeconds % 60)
    }
}
