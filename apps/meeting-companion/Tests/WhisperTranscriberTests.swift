import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func transcriptOutputLivesBesideAudio() {
    let audio = URL(fileURLWithPath: "/tmp/meeting/system-audio.m4a")
    #expect(WhisperTranscriber.outputPrefix(for: audio) == "/tmp/meeting/transcript")
}

@Test func activeModelNameIsHumanReadable() {
    #expect(!WhisperInstallation.activeModelName.hasSuffix(".bin"))
}
