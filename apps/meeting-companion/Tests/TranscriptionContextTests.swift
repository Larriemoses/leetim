import Foundation
import Testing
@testable import LeetimMeetingCompanion

@Test func transcriptionDefaultsToEnglishForBusinessCalls() {
    let suite = "TranscriptionLanguageTests-\(UUID().uuidString)"
    let defaults = UserDefaults(suiteName: suite)!
    defer { defaults.removePersistentDomain(forName: suite) }
    #expect(TranscriptionContext.language(defaults: defaults) == "en")
    defaults.set("auto", forKey: "transcriptionLanguage")
    #expect(TranscriptionContext.language(defaults: defaults) == "auto")
}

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
