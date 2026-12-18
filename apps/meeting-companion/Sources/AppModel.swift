import AppKit
import Foundation
import UniformTypeIdentifiers

@MainActor
final class AppModel: ObservableObject {
    @Published var meetings: [MeetingRecord] = []
    @Published var selectedMeetingID: UUID?
    @Published var consentConfirmed = false
    @Published var notice: String?
    @Published var libraryNotice: String?
    @Published var isPreparingParakeet = false
    @Published var parakeetPreparationError: String?
    @Published var summarizingMeetingIDs: Set<UUID> = []

    let capture = MeetingCaptureService()
    let liveTranscript = LiveTranscriptBuffer()
    let launchAtLogin = LaunchAtLoginManager()
    let transcriber = TranscriptionCoordinator()
    let summarizer = MeetingSummarizer()
    let store = MeetingStore()

    init() {
        meetings = store.loadMeetings()
        capture.onRecordingFinished = { [weak self] draft in
            guard let self else { return }
            Task { @MainActor in
                var meeting = draft
                self.meetings.insert(meeting, at: 0)
                self.store.save(meeting)
                self.selectedMeetingID = meeting.id
                do {
                    meeting.transcriptionState = .transcribing
                    self.replace(meeting)
                    let result = try await self.transcriber.transcribeStructured(audioURL: meeting.audioURL)
                    meeting.transcript = result.text
                    meeting.transcriptSegments = result.segments
                    meeting.transcriptionEngine = result.engineName
                    meeting.transcriptionProcessingTime = result.processingTime
                    meeting.transcriptionConfidence = result.confidence
                    meeting.transcriptionState = .complete
                    self.store.writeTranscript(meeting)
                } catch {
                    meeting.transcriptionState = .failed(error.localizedDescription)
                }
                self.replace(meeting)
                self.store.save(meeting)
                if case .complete = meeting.transcriptionState {
                    self.generateInsights(for: meeting)
                }
            }
        }
    }

    func startRecording() async {
        guard consentConfirmed else {
            notice = "Confirm that participants have been informed before recording."
            return
        }
        do {
            liveTranscript.begin()
            try await capture.start()
            notice = nil
        } catch {
            liveTranscript.finish()
            notice = error.localizedDescription
        }
    }

    func stopRecording() async {
        await capture.stop()
        liveTranscript.finish()
    }

    func prepareParakeet() {
        guard !isPreparingParakeet else { return }
        isPreparingParakeet = true
        parakeetPreparationError = nil
        Task { @MainActor in
            do {
                try await transcriber.prepareParakeet()
                showLibraryNotice("Parakeet is ready")
            } catch {
                parakeetPreparationError = error.localizedDescription
            }
            isPreparingParakeet = false
        }
    }

    func delete(_ meeting: MeetingRecord) {
        store.delete(meeting)
        meetings.removeAll { $0.id == meeting.id }
        if selectedMeetingID == meeting.id { selectedMeetingID = meetings.first?.id }
    }

    func reveal(_ meeting: MeetingRecord) {
        NSWorkspace.shared.activateFileViewerSelecting([meeting.folderURL])
    }

    func retryTranscription(_ meeting: MeetingRecord) {
        Task { @MainActor in
            var updated = meeting
            do {
                backupTranscriptBeforeRetranscription(updated)
                updated.transcriptionState = .transcribing
                replace(updated)
                store.save(updated)
                let result = try await transcriber.transcribeStructured(audioURL: updated.audioURL)
                updated.transcript = result.text
                updated.transcriptSegments = result.segments
                updated.transcriptionEngine = result.engineName
                updated.transcriptionProcessingTime = result.processingTime
                updated.transcriptionConfidence = result.confidence
                updated.transcriptionState = .complete
                store.writeTranscript(updated)
            } catch {
                updated.transcriptionState = .failed(error.localizedDescription)
            }
            replace(updated)
            store.save(updated)
            if case .complete = updated.transcriptionState {
                generateInsights(for: updated)
            }
        }
    }

    func generateInsights(for meeting: MeetingRecord) {
        guard !summarizingMeetingIDs.contains(meeting.id) else { return }
        summarizingMeetingIDs.insert(meeting.id)
        Task { @MainActor in
            var updated = meeting
            do {
                updated.insights = try await summarizer.summarize(updated)
                replace(updated)
                store.save(updated)
                store.writeTranscript(updated)
                showLibraryNotice("Meeting overview generated")
            } catch {
                showLibraryNotice(error.localizedDescription)
            }
            summarizingMeetingIDs.remove(meeting.id)
        }
    }

    private func backupTranscriptBeforeRetranscription(_ meeting: MeetingRecord) {
        guard !meeting.transcript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd-HHmmss"
        let backupURL = meeting.folderURL.appending(
            path: "transcript-before-retranscription-\(formatter.string(from: Date())).txt"
        )
        try? meeting.transcript.write(to: backupURL, atomically: true, encoding: .utf8)
    }

    func copyTranscript(_ meeting: MeetingRecord) {
        NSPasteboard.general.clearContents()
        NSPasteboard.general.setString(meeting.transcript, forType: .string)
        showLibraryNotice("Transcript copied")
    }

    func exportTranscript(_ meeting: MeetingRecord, asMarkdown: Bool) {
        let panel = NSSavePanel()
        panel.title = "Export transcript"
        panel.nameFieldStringValue = sanitizedFilename(meeting.title) + (asMarkdown ? ".md" : ".txt")
        panel.allowedContentTypes = [asMarkdown ? (UTType(filenameExtension: "md") ?? .plainText) : .plainText]
        guard panel.runModal() == .OK, let url = panel.url else { return }
        let content = asMarkdown
            ? "# \(meeting.title)\n\nRecorded \(meeting.startedAt.formatted(date: .long, time: .shortened))\n\n\(meeting.transcript)\n"
            : meeting.transcript
        do {
            try content.write(to: url, atomically: true, encoding: .utf8)
            showLibraryNotice("Transcript exported")
        } catch {
            showLibraryNotice("Export failed: \(error.localizedDescription)")
        }
    }

    func exportPDF(_ meeting: MeetingRecord, includeTranscript: Bool) {
        let panel = NSSavePanel()
        panel.title = includeTranscript ? "Export meeting report and transcript" : "Export meeting minutes"
        let suffix = includeTranscript ? "-full-report.pdf" : "-minutes.pdf"
        panel.nameFieldStringValue = sanitizedFilename(meeting.title) + suffix
        panel.allowedContentTypes = [.pdf]
        guard panel.runModal() == .OK, let url = panel.url else { return }
        do {
            try MeetingPDFExporter.write(meeting, to: url, includeTranscript: includeTranscript)
            showLibraryNotice("PDF exported")
        } catch {
            showLibraryNotice("PDF export failed: \(error.localizedDescription)")
        }
    }

    func renameSpeaker(_ meeting: MeetingRecord, from oldName: String, to newName: String) {
        let clean = newName.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, var segments = meeting.transcriptSegments else { return }
        for index in segments.indices where segments[index].displaySpeaker == oldName {
            segments[index].speakerLabel = clean
        }
        var updated = meeting
        updated.transcriptSegments = segments
        updated.transcript = WhisperTranscriber.render(segments)
        updated.insights = nil
        replace(updated)
        store.save(updated)
        store.writeTranscript(updated)
        showLibraryNotice("Speaker renamed")
    }

    func rename(_ meeting: MeetingRecord, title: String) {
        let clean = title.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty else { return }
        var updated = meeting
        updated.title = clean
        replace(updated)
        store.save(updated)
        store.writeTranscript(updated)
        showLibraryNotice("Meeting renamed")
    }

    func correctSegment(_ meeting: MeetingRecord, segmentID: UUID, text: String) {
        let clean = text.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !clean.isEmpty, var segments = meeting.transcriptSegments,
              let index = segments.firstIndex(where: { $0.id == segmentID }) else { return }
        var updated = meeting
        segments[index].text = clean
        segments[index].fillerWords = WhisperTranscriber.detectFillers(in: clean)
        updated.transcriptSegments = segments
        updated.transcript = WhisperTranscriber.render(segments)
        replace(updated)
        store.save(updated)
        store.writeTranscript(updated)
        showLibraryNotice("Caption corrected")
    }

    private func showLibraryNotice(_ message: String) {
        libraryNotice = message
        Task { @MainActor [weak self] in
            try? await Task.sleep(for: .seconds(2))
            if self?.libraryNotice == message { self?.libraryNotice = nil }
        }
    }

    private func sanitizedFilename(_ title: String) -> String {
        title.replacingOccurrences(of: "[^A-Za-z0-9 _-]", with: "", options: .regularExpression)
    }

    private func replace(_ meeting: MeetingRecord) {
        if let index = meetings.firstIndex(where: { $0.id == meeting.id }) { meetings[index] = meeting }
    }
}
