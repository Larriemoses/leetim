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

@Test func repeatedLongPhraseIsSuppressedEvenWhenTracksAreInterleaved() {
    let segments = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 0, endMilliseconds: 2_000, text: "Is that ringing a bell?", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .you, startMilliseconds: 500, endMilliseconds: 1_500, text: "Yes sir.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 3_000, endMilliseconds: 5_000, text: "Is that ringing a bell?", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    let cleaned = WhisperTranscriber.removingHallucinatedRepetitions(from: segments)
    #expect(cleaned.map(\.text) == ["Is that ringing a bell?", "Yes sir."])
}

@Test func rapidShortAcknowledgementLoopKeepsAtMostTwo() {
    let segments = [0, 1_000, 2_000, 3_000].map {
        TranscriptSegment(speaker: .you, startMilliseconds: $0, endMilliseconds: $0 + 500, text: "Thank you.", fillerWords: [], overlapsAnotherSpeaker: false)
    }
    #expect(WhisperTranscriber.removingHallucinatedRepetitions(from: segments).count == 2)
}

@Test func splitSystemSegmentsRemoveMatchingMicrophoneEcho() {
    let segments = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 0, endMilliseconds: 2_000, text: "We should send the updated", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 2_000, endMilliseconds: 4_000, text: "proposal to Laura tomorrow morning.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .you, startMilliseconds: 0, endMilliseconds: 4_000, text: "We should send the updated proposal to Laura tomorrow morning.", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    let cleaned = WhisperTranscriber.removingCrossTrackEchoes(from: segments)
    #expect(cleaned.count == 2)
    #expect(cleaned.allSatisfy { $0.speaker == .meeting })
}

@Test func tinyTimingCollisionIsNotCalledAnInterruption() {
    var segments = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 0, endMilliseconds: 3_000, text: "I will send the report.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .you, startMilliseconds: 2_900, endMilliseconds: 4_000, text: "Okay sir.", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    WhisperTranscriber.markOverlaps(in: &segments)
    #expect(segments.allSatisfy { !$0.overlapsAnotherSpeaker })
}
