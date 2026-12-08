import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func transcriptionContextIncludesNigerianVocabularyAndCustomTerms() {
    let suite = "TranscriptionContextTests-\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    defaults.set(true, forKey: "useNigerianTranscriptionContext")
    defaults.set("FaithCine, Olarewaju Adebulu", forKey: "transcriptionVocabulary")

    let prompt = TranscriptionContext.prompt(defaults: defaults) ?? ""
    #expect(prompt.contains("Bola Ahmed Tinubu"))
    #expect(prompt.contains("Imo State"))
    #expect(prompt.contains("FaithCine"))
    #expect(prompt.contains("Olarewaju Adebulu"))
}
