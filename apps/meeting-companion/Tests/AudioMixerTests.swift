import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func combinedAudioLivesBesideMeetingTracks() {
    let selected = URL(fileURLWithPath: "/tmp/meeting/system-audio.m4a")
    #expect(AudioMixer.combinedAudioURL(for: selected).path == "/tmp/meeting/combined-audio.m4a")
}
