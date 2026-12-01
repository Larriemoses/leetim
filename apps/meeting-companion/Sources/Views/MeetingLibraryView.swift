import SwiftUI

struct MeetingLibraryView: View {
    @EnvironmentObject private var app: AppModel

    private var selected: MeetingRecord? { app.meetings.first { $0.id == app.selectedMeetingID } }

    var body: some View {
        NavigationSplitView {
            List(app.meetings, selection: $app.selectedMeetingID) { meeting in
                VStack(alignment: .leading, spacing: 4) {
                    Text(meeting.title).font(.headline)
                    Text(meeting.startedAt.formatted(date: .abbreviated, time: .shortened)).font(.caption).foregroundStyle(.secondary)
                }.tag(meeting.id)
            }
            .navigationTitle("Meetings")
        } detail: {
            if let meeting = selected {
                VStack(alignment: .leading, spacing: 16) {
                    HStack {
                        VStack(alignment: .leading) {
                            Text(meeting.title).font(.largeTitle.bold())
                            Text(meeting.startedAt.formatted(date: .long, time: .shortened)).foregroundStyle(.secondary)
                        }
                        Spacer()
                        Button("Show files") { app.reveal(meeting) }
                        Button("Delete", role: .destructive) { app.delete(meeting) }
                    }
                    Divider()
                    switch meeting.transcriptionState {
                    case .pending: ContentUnavailableView("Waiting to transcribe", systemImage: "clock")
                    case .transcribing: ProgressView("Transcribing locally…").frame(maxWidth: .infinity, maxHeight: .infinity)
                    case .failed(let message):
                        ContentUnavailableView {
                            Label("Transcription failed", systemImage: "exclamationmark.triangle")
                        } description: {
                            Text(message)
                        } actions: {
                            Button("Retry transcription") { app.retryTranscription(meeting) }
                                .buttonStyle(.borderedProminent)
                        }
                    case .complete: ScrollView { Text(meeting.transcript).textSelection(.enabled).frame(maxWidth: .infinity, alignment: .leading) }
                    }
                }.padding(24)
            } else {
                ContentUnavailableView("No meeting selected", systemImage: "waveform.badge.mic")
            }
        }
    }
}
