import AppKit
import Foundation

@MainActor
final class AppModel: ObservableObject {
    @Published var meetings: [MeetingRecord] = []
    @Published var selectedMeetingID: UUID?
    @Published var consentConfirmed = false
    @Published var notice: String?

    let capture = MeetingCaptureService()
    let liveTranscript = LiveTranscriptBuffer()
    let launchAtLogin = LaunchAtLoginManager()
    let transcriber = WhisperTranscriber()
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
                    meeting.transcript = try await self.transcriber.transcribe(audioURL: meeting.audioURL)
                    meeting.transcriptionState = .complete
                    self.store.writeTranscript(meeting)
                } catch {
                    meeting.transcriptionState = .failed(error.localizedDescription)
                }
                self.replace(meeting)
                self.store.save(meeting)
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
                updated.transcriptionState = .transcribing
                replace(updated)
                store.save(updated)
                updated.transcript = try await transcriber.transcribe(audioURL: updated.audioURL)
                updated.transcriptionState = .complete
                store.writeTranscript(updated)
            } catch {
                updated.transcriptionState = .failed(error.localizedDescription)
            }
            replace(updated)
            store.save(updated)
        }
    }

    private func replace(_ meeting: MeetingRecord) {
        if let index = meetings.firstIndex(where: { $0.id == meeting.id }) { meetings[index] = meeting }
    }
}
