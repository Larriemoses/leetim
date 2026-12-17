import Foundation

enum TranscriptionContext {
    static func language(defaults: UserDefaults = .standard) -> String {
        let configured = defaults.string(forKey: "transcriptionLanguage")?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return configured?.isEmpty == false ? configured! : "en"
    }

    static let builtInNigerianVocabulary = [
        "Nigeria", "Nigerian", "Abuja", "Lagos", "Owerri", "Imo State", "Anambra State",
        "Enugu State", "Abia State", "Rivers State", "Edo State", "Ogun State", "Oyo State",
        "President Bola Ahmed Tinubu", "Goodluck Jonathan", "Muhammadu Buhari", "Peter Obi",
        "Ngozi Okonjo-Iweala", "Wole Soyinka", "Femi Otedola", "Aliko Dangote",
        "Apostle Emmanuel Iren", "Apostle Femi Lazarus", "Pastor E. A. Adeboye",
        "Bishop David Oyedepo", "Pastor Chris Oyakhilome", "Holy Ghost", "Scripture",
    ]

    static func prompt(defaults: UserDefaults = .standard) -> String? {
        let terms = terms(defaults: defaults)
        guard !terms.isEmpty else { return nil }
        return "Context and preferred spellings: " + terms.joined(separator: ", ") + "."
    }

    static func terms(defaults: UserDefaults = .standard) -> [String] {
        let useNigerianContext = defaults.object(forKey: "useNigerianTranscriptionContext") as? Bool ?? true
        let custom = defaults.string(forKey: "transcriptionVocabulary")?
            .split(whereSeparator: { $0 == "," || $0 == "\n" })
            .map { $0.trimmingCharacters(in: .whitespacesAndNewlines) }
            .filter { !$0.isEmpty } ?? []
        return (useNigerianContext ? builtInNigerianVocabulary : []) + custom
    }
}
