import Foundation

struct MeetingRecord: Identifiable, Codable, Hashable, Sendable {
    enum TranscriptionState: Codable, Hashable, Sendable {
        case pending
        case transcribing
        case complete
        case failed(String)
    }

    var id: UUID
    var title: String
    var startedAt: Date
    var endedAt: Date
    var folderPath: String
    var audioFilename: String
    var transcript: String
    var transcriptSegments: [TranscriptSegment]? = nil
    var transcriptionEngine: String? = nil
    var transcriptionProcessingTime: TimeInterval? = nil
    var transcriptionConfidence: Float? = nil
    var insights: MeetingInsights? = nil
    var transcriptionState: TranscriptionState

    var folderURL: URL { URL(fileURLWithPath: folderPath, isDirectory: true) }
    var audioURL: URL { folderURL.appending(path: audioFilename) }
    var duration: TimeInterval { endedAt.timeIntervalSince(startedAt) }
}
