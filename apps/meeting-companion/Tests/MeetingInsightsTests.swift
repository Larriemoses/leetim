import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func meetingAnalyticsReportsTurnsInterruptionsFillersAndTalkShare() {
    let segments = [
        TranscriptSegment(
            speaker: .you,
            startMilliseconds: 0,
            endMilliseconds: 4_000,
            text: "Um, I will prepare the cloud migration plan.",
            fillerWords: ["um"],
            overlapsAnotherSpeaker: false
        ),
        TranscriptSegment(
            speaker: .meeting,
            startMilliseconds: 4_000,
            endMilliseconds: 10_000,
            text: "The migration plan should include the deployment schedule.",
            fillerWords: [],
            overlapsAnotherSpeaker: true
        ),
    ]
    let meeting = MeetingRecord(
        id: UUID(),
        title: "Cloud planning",
        startedAt: Date(timeIntervalSince1970: 0),
        endedAt: Date(timeIntervalSince1970: 10),
        folderPath: "/tmp/cloud-planning",
        audioFilename: "meeting.wav",
        transcript: segments.map(\.text).joined(separator: " "),
        transcriptSegments: segments,
        transcriptionState: .complete
    )

    let analytics = MeetingAnalytics(meeting: meeting)

    #expect(analytics.speakerTurns == 2)
    #expect(analytics.interruptions == 1)
    #expect(analytics.fillerWords == 1)
    #expect(analytics.yourTalkShare == 40)
    #expect(analytics.topics.contains("Migration"))
    #expect(analytics.topics.contains("Plan"))
}

@Test func meetingInsightsRemainOptionalWhenDecodingOlderMetadata() throws {
    let json = """
    {
      "id": "6DE38B0E-DCE7-44A8-AD9F-A206F9828750",
      "title": "Legacy meeting",
      "startedAt": 0,
      "endedAt": 20,
      "folderPath": "/tmp/legacy",
      "audioFilename": "meeting.wav",
      "transcript": "A legacy transcript.",
      "transcriptionState": { "complete": {} }
    }
    """

    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .secondsSince1970
    let meeting = try decoder.decode(MeetingRecord.self, from: Data(json.utf8))

    #expect(meeting.insights == nil)
}

@Test func meetingReportExportsAsPDF() throws {
    let meeting = MeetingRecord(
        id: UUID(),
        title: "Weekly cloud review",
        startedAt: Date(timeIntervalSince1970: 0),
        endedAt: Date(timeIntervalSince1970: 1_800),
        folderPath: "/tmp/weekly-cloud-review",
        audioFilename: "meeting.wav",
        transcript: "[00:00] Speaker 1\nWe reviewed the migration plan and approved the next deployment.",
        insights: MeetingInsights(
            headline: "Cloud migration review and deployment decision",
            meetingType: "Weekly team meeting",
            overview: "The team reviewed migration progress and agreed on the next deployment.",
            topics: ["Cloud migration"],
            decisions: ["Proceed with the next deployment"],
            actionItems: ["Engineering prepares the release"],
            keyOutcome: "The deployment can proceed.",
            generatedAt: Date(timeIntervalSince1970: 1_800),
            provider: "Test"
        ),
        transcriptionState: .complete
    )
    let url = FileManager.default.temporaryDirectory.appending(path: "leetim-report-\(UUID()).pdf")

    try MeetingPDFExporter.write(meeting, to: url, includeTranscript: true)
    let data = try Data(contentsOf: url)

    #expect(data.starts(with: Data("%PDF".utf8)))
    #expect(data.count > 1_000)
}
