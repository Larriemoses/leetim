import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func meetingDurationUsesStartAndEndDates() {
    let start = Date(timeIntervalSince1970: 100)
    let meeting = MeetingRecord(id: UUID(), title: "Review", startedAt: start, endedAt: start.addingTimeInterval(90), folderPath: "/tmp/review", audioFilename: "audio.m4a", transcript: "", transcriptionState: .pending)
    #expect(meeting.duration == 90)
}

@Test func meetingRecordDecodesISO8601MetadataWithoutStructuredSegments() throws {
    let json = #"{"id":"2EB5ED89-1CC0-4C89-85EF-B1643F647D58","title":"Legacy meeting","startedAt":"2026-12-08T10:00:00Z","endedAt":"2026-12-08T10:01:00Z","folderPath":"/tmp/meeting","audioFilename":"system-audio.m4a","transcript":"Hello","transcriptionState":{"complete":{}}}"#
    let decoder = JSONDecoder()
    decoder.dateDecodingStrategy = .iso8601
    let record = try decoder.decode(MeetingRecord.self, from: Data(json.utf8))
    #expect(record.title == "Legacy meeting")
    #expect(record.transcriptSegments == nil)
}
