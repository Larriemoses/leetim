import Testing
@testable import LeetimMeetingCompanion

@MainActor
@Test func provisionalTranscriptIsReplacedAndThenConfirmed() {
    let buffer = LiveTranscriptBuffer()
    buffer.begin()
    buffer.updateProvisional("We should ship", at: 2)
    buffer.updateProvisional("We should ship Friday", at: 3)

    #expect(buffer.segments.count == 1)
    #expect(buffer.segments[0].text == "We should ship Friday")
    #expect(buffer.segments[0].state == .provisional)

    buffer.confirm("We should ship Friday.", from: 1, to: 4)
    #expect(buffer.segments.count == 1)
    #expect(buffer.segments[0].state == .confirmed)
    #expect(buffer.confirmedText == "We should ship Friday.")
}
