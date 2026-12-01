import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func defaultWhisperModelUsesApplicationSupport() {
    #expect(WhisperInstallation.defaultModelURL.lastPathComponent == WhisperInstallation.modelFilename)
    #expect(WhisperInstallation.defaultModelURL.path.contains("Library/Application Support/Leetim/Models"))
}
