import Foundation

struct MeetingStore: Sendable {
    static var rootURL: URL {
        FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            .appending(path: "Leetim Meetings", directoryHint: .isDirectory)
    }

    static func makeSessionFolder(startedAt: Date) throws -> URL {
        let year = Calendar.current.component(.year, from: startedAt)
        let formatter = DateFormatter(); formatter.dateFormat = "yyyy-MM-dd HH-mm-ss"
        let folder = rootURL.appending(path: String(year), directoryHint: .isDirectory)
            .appending(path: formatter.string(from: startedAt), directoryHint: .isDirectory)
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        return folder
    }

    func loadMeetings() -> [MeetingRecord] {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .iso8601
        guard let enumerator = FileManager.default.enumerator(at: Self.rootURL, includingPropertiesForKeys: nil) else { return [] }
        return enumerator.compactMap { item in
            guard let url = item as? URL, url.lastPathComponent == "metadata.json",
                  let data = try? Data(contentsOf: url),
                  let record = try? decoder.decode(MeetingRecord.self, from: data) else { return nil }
            return record
        }.sorted { $0.startedAt > $1.startedAt }
    }

    func save(_ meeting: MeetingRecord) {
        let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted, .sortedKeys]; encoder.dateEncodingStrategy = .iso8601
        try? encoder.encode(meeting).write(to: meeting.folderURL.appending(path: "metadata.json"), options: .atomic)
    }

    func writeTranscript(_ meeting: MeetingRecord) {
        let markdown = """
        ---
        type: meeting
        date: \(meeting.startedAt.formatted(.iso8601.year().month().day()))
        source: local-recording
        transcription_model: \(meeting.transcriptionEngine ?? WhisperTranscriber.modelName)
        transcription_seconds: \(meeting.transcriptionProcessingTime.map { String(format: "%.2f", $0) } ?? "unknown")
        transcription_confidence: \(meeting.transcriptionConfidence.map { String(format: "%.3f", $0) } ?? "unknown")
        consent_confirmed: true
        status: unreviewed
        ---

        # \(meeting.title)

        \(insightsMarkdown(meeting.insights))

        \(meeting.transcript)
        """
        try? markdown.write(to: meeting.folderURL.appending(path: "transcript.md"), atomically: true, encoding: .utf8)
    }

    private func insightsMarkdown(_ insights: MeetingInsights?) -> String {
        guard let insights else { return "" }
        func list(_ values: [String]) -> String {
            values.isEmpty ? "- None recorded" : values.map { "- \($0)" }.joined(separator: "\n")
        }
        return """
        ## Meeting overview

        \(insights.overview)

        **Topics**
        \(list(insights.topics))

        **Decisions**
        \(list(insights.decisions))

        **Action items**
        \(list(insights.actionItems))

        """
    }

    func delete(_ meeting: MeetingRecord) { try? FileManager.default.removeItem(at: meeting.folderURL) }
}
