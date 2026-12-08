import Testing
@testable import LeetimMeetingCompanion

@Test func fillerWordsAreDetected() {
    #expect(WhisperTranscriber.detectFillers(in: "Um, you know, I think so.") == ["um", "you know"])
}

@Test func overlappingDifferentSpeakersAreMarkedAsInterruptions() {
    var segments = [
        TranscriptSegment(speaker: .you, startMilliseconds: 0, endMilliseconds: 3_000, text: "Let me explain.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 2_500, endMilliseconds: 4_000, text: "Sorry to interrupt.", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    WhisperTranscriber.markOverlaps(in: &segments)
    #expect(segments.allSatisfy { $0.overlapsAnotherSpeaker })
}
