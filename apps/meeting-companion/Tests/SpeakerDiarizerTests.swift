import FluidAudio
import Testing
@testable import LeetimMeetingCompanion

@Test func diarizationReusesTheSameLabelForReturningSpeaker() {
    let transcript = [
        TranscriptSegment(speaker: .meeting, startMilliseconds: 0, endMilliseconds: 2_000, text: "Welcome everyone.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 2_100, endMilliseconds: 4_000, text: "Here is my update.", fillerWords: [], overlapsAnotherSpeaker: false),
        TranscriptSegment(speaker: .meeting, startMilliseconds: 4_100, endMilliseconds: 6_000, text: "Let us decide today.", fillerWords: [], overlapsAnotherSpeaker: false),
    ]
    let voices = [
        TimedSpeakerSegment(speakerId: "S4", embedding: [], startTimeSeconds: 0, endTimeSeconds: 2, qualityScore: 1),
        TimedSpeakerSegment(speakerId: "S8", embedding: [], startTimeSeconds: 2.1, endTimeSeconds: 4, qualityScore: 1),
        TimedSpeakerSegment(speakerId: "S4", embedding: [], startTimeSeconds: 4.1, endTimeSeconds: 6, qualityScore: 1),
    ]

    let labelled = SpeakerDiarizer.assign(voices, to: transcript)

    #expect(labelled[0].speakerLabel == labelled[2].speakerLabel)
    #expect(labelled[0].speakerLabel != labelled[1].speakerLabel)
    #expect(Set(labelled.compactMap(\.speakerLabel)).count == 2)
}

@Test func microphoneTrackRemainsLabelledAsYou() {
    let transcript = [TranscriptSegment(
        speaker: .you, startMilliseconds: 0, endMilliseconds: 1_000,
        text: "My contribution.", fillerWords: [], overlapsAnotherSpeaker: false
    )]
    let voices = [TimedSpeakerSegment(
        speakerId: "S1", embedding: [], startTimeSeconds: 0, endTimeSeconds: 1, qualityScore: 1
    )]

    #expect(SpeakerDiarizer.assign(voices, to: transcript)[0].displaySpeaker == "You")
}
