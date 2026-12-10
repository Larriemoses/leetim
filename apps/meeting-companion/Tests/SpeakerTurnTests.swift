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

@Test func matchingSystemAndMicrophoneEchoKeepsOnlySystemAudio() {
    let segments = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 0, endMilliseconds: 30_000, text: "Given how I entered into the year, I would say it was a good year of opening my heart up.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .you, startMilliseconds: 0, endMilliseconds: 30_200, text: "Given how I entered into the year, I'd say it was a good year of opening my heart up.", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    let cleaned = WhisperTranscriber.removingCrossTrackEchoes(from: segments)
    #expect(cleaned.count == 1)
    #expect(cleaned[0].speaker == .meeting)
}

@Test func genuinelyDifferentOverlappingSpeechIsNotRemoved() {
    let segments = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 0, endMilliseconds: 3_000, text: "The report is due on Friday.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .you, startMilliseconds: 1_000, endMilliseconds: 2_500, text: "Sorry, could you repeat the deadline?", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    #expect(WhisperTranscriber.removingCrossTrackEchoes(from: segments).count == 2)
}

@Test func nearbyDecoderRepetitionKeepsOnlyFirstSegment() {
    let segments = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 10_000, endMilliseconds: 12_000, text: "That is a profound statement.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 12_200, endMilliseconds: 14_000, text: "That is a profound statement.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 14_200, endMilliseconds: 16_000, text: "A new idea begins here.", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    let cleaned = WhisperTranscriber.removingHallucinatedRepetitions(from: segments)
    #expect(cleaned.map(\.text) == ["That is a profound statement.", "A new idea begins here."])
}

@Test func repeatedClausesInsideOneSegmentAreCollapsed() {
    let segment = TranscriptSegment(
        speaker: .meeting, startMilliseconds: 0, endMilliseconds: 3_000,
        text: "of the tax collector, of the tax collector, of the tax collector, then the speaker continues",
        fillerWords: [], overlapsAnotherSpeaker: false
    )
    let cleaned = WhisperTranscriber.removingHallucinatedRepetitions(from: [segment])
    #expect(cleaned[0].text == "of the tax collector, of the tax collector, then the speaker continues")
}
