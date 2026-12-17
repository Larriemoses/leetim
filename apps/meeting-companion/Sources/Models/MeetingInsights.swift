import Foundation

struct MeetingInsights: Codable, Hashable, Sendable {
    var overview: String
    var topics: [String]
    var decisions: [String]
    var actionItems: [String]
    var generatedAt: Date
    var provider: String
}

struct MeetingAnalytics: Sendable {
    var wordCount: Int
    var speakerTurns: Int
    var interruptions: Int
    var fillerWords: Int
    var topics: [String]
    var yourTalkShare: Int?

    init(meeting: MeetingRecord) {
        let segments = meeting.transcriptSegments ?? []
        let text = segments.isEmpty ? meeting.transcript : segments.map(\.text).joined(separator: " ")
        let words = Self.words(in: text)
        wordCount = words.count
        speakerTurns = segments.count
        interruptions = segments.filter(\.overlapsAnotherSpeaker).count
        fillerWords = segments.flatMap(\.fillerWords).count
        topics = Self.topics(from: words)

        let yourTime = segments.filter { $0.speaker == .you }
            .reduce(0) { $0 + max(0, $1.endMilliseconds - $1.startMilliseconds) }
        let meetingTime = segments.filter { $0.speaker == .meeting }
            .reduce(0) { $0 + max(0, $1.endMilliseconds - $1.startMilliseconds) }
        let total = yourTime + meetingTime
        yourTalkShare = total > 0 ? Int((Double(yourTime) / Double(total) * 100).rounded()) : nil
    }

    private static func words(in text: String) -> [String] {
        text.lowercased()
            .components(separatedBy: CharacterSet.alphanumerics.inverted)
            .filter { $0.count > 2 }
    }

    private static func topics(from words: [String]) -> [String] {
        let stopWords: Set<String> = [
            "about", "after", "again", "also", "because", "been", "before", "being", "between",
            "could", "does", "doing", "from", "going", "have", "into", "just", "like", "meeting",
            "more", "really", "said", "should", "some", "than", "that", "their", "them", "then",
            "there", "these", "they", "thing", "this", "those", "through", "very", "want", "what",
            "when", "where", "which", "will", "with", "would", "yeah", "your", "audio", "speaker",
        ]
        let counts = words.reduce(into: [String: Int]()) { counts, word in
            guard word.count >= 4, !stopWords.contains(word), Int(word) == nil else { return }
            counts[word, default: 0] += 1
        }
        return counts.sorted {
            $0.value == $1.value ? $0.key < $1.key : $0.value > $1.value
        }.prefix(5).map { $0.key.capitalized }
    }
}
