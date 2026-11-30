import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func meetingDurationUsesStartAndEndDates() {
    let start = Date(timeIntervalSince1970: 100)
    let meeting = MeetingRecord(id: UUID(), title: "Review", startedAt: start, endedAt: start.addingTimeInterval(90), folderPath: "/tmp/review", audioFilename: "audio.m4a", transcript: "", transcriptionState: .pending)
    #expect(meeting.duration == 90)
}
