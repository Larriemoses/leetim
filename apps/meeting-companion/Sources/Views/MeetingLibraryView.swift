import Charts
import SwiftUI

struct MeetingLibraryView: View {
    @EnvironmentObject private var app: AppModel

    private var selected: MeetingRecord? { app.meetings.first { $0.id == app.selectedMeetingID } }

    var body: some View {
        NavigationSplitView {
            VStack(spacing: 0) {
                HStack {
                    LeetimWordmark()
                    Spacer()
                    Text("LOCAL")
                        .font(.caption2.bold()).tracking(1.4)
                        .foregroundStyle(.mint)
                        .padding(.horizontal, 8).padding(.vertical, 5)
                        .background(.mint.opacity(0.12), in: Capsule())
                }
                .padding(18)

                if app.meetings.isEmpty {
                    ContentUnavailableView("No meetings yet", systemImage: "waveform.badge.mic", description: Text("Start a recording from the menu bar."))
                } else {
                    List(app.meetings, selection: $app.selectedMeetingID) { meeting in
                        MeetingRow(meeting: meeting).tag(meeting.id)
                    }
                    .listStyle(.sidebar)
                }
            }
            .background(Color(nsColor: .windowBackgroundColor))
            .navigationSplitViewColumnWidth(min: 250, ideal: 290, max: 340)
        } detail: {
            ZStack {
                LinearGradient(
                    colors: [Color(red: 0.055, green: 0.065, blue: 0.08), Color(red: 0.09, green: 0.105, blue: 0.13)],
                    startPoint: .topLeading,
                    endPoint: .bottomTrailing
                ).ignoresSafeArea()

                if let meeting = selected {
                    MeetingDetailView(meeting: meeting)
                        .id(meeting.id)
                        .transition(.opacity.combined(with: .move(edge: .trailing)))
                } else {
                    VStack(spacing: 16) {
                        LeetimMark(size: 54)
                        Text("Select a meeting").font(.title2.bold())
                        Text("Review speaker turns, copy text or export your transcript.")
                            .foregroundStyle(.secondary)
                    }
                }
            }
            .animation(.easeInOut(duration: 0.24), value: app.selectedMeetingID)
            .overlay(alignment: .top) {
                if let notice = app.libraryNotice {
                    Label(notice, systemImage: "checkmark.circle.fill")
                        .font(.callout.weight(.medium))
                        .padding(.horizontal, 14).padding(.vertical, 9)
                        .background(.ultraThinMaterial, in: Capsule())
                        .padding(.top, 16)
                        .transition(.move(edge: .top).combined(with: .opacity))
                }
            }
        }
    }
}

private struct MeetingRow: View {
    let meeting: MeetingRecord

    var body: some View {
        HStack(spacing: 11) {
            ZStack {
                RoundedRectangle(cornerRadius: 10).fill(.cyan.opacity(0.12))
                Image(systemName: "waveform").foregroundStyle(.cyan)
            }
            .frame(width: 38, height: 38)
            VStack(alignment: .leading, spacing: 3) {
                Text(meeting.title).font(.headline).lineLimit(1)
                Text(meeting.startedAt.formatted(date: .abbreviated, time: .shortened))
                    .font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding(.vertical, 5)
    }
}

private struct MeetingDetailView: View {
    private enum Section: String, CaseIterable { case overview = "Overview"; case transcript = "Transcript" }
    @EnvironmentObject private var app: AppModel
    let meeting: MeetingRecord
    @State private var title: String
    @State private var showingRetranscriptionConfirmation = false
    @State private var selectedSection: Section = .overview
    @State private var speakerToRename: String?
    @State private var speakerNameDraft = ""

    init(meeting: MeetingRecord) {
        self.meeting = meeting
        _title = State(initialValue: meeting.title)
    }

    var body: some View {
        ScrollView {
            LazyVStack(alignment: .leading, spacing: 18) {
                header
                Picker("Meeting section", selection: $selectedSection) {
                    ForEach(Section.allCases, id: \.self) { Text($0.rawValue).tag($0) }
                }
                .pickerStyle(.segmented)
                .frame(maxWidth: 360)
                if selectedSection == .overview { overviewDashboard } else { transcriptContent }
            }
            .padding(28)
            .frame(maxWidth: 1_080)
            .frame(maxWidth: .infinity)
        }
        .confirmationDialog(
            "Re-transcribe this meeting?",
            isPresented: $showingRetranscriptionConfirmation,
            titleVisibility: .visible
        ) {
            Button("Re-transcribe with active model") { app.retryTranscription(meeting) }
            Button("Cancel", role: .cancel) {}
        } message: {
            Text("Leetim will preserve a backup of the current transcript, then use \(TranscriptionEngineChoice.selected.title).")
        }
        .sheet(isPresented: Binding(
            get: { speakerToRename != nil },
            set: { if !$0 { speakerToRename = nil } }
        )) {
            VStack(alignment: .leading, spacing: 16) {
                Text("Name this speaker").font(.title2.bold())
                Text("Every matching \(speakerToRename ?? "speaker") turn in this meeting will be updated.")
                    .foregroundStyle(.secondary)
                TextField("Speaker name", text: $speakerNameDraft)
                HStack {
                    Spacer()
                    Button("Cancel") { speakerToRename = nil }
                    Button("Save") {
                        if let oldName = speakerToRename { app.renameSpeaker(meeting, from: oldName, to: speakerNameDraft) }
                        speakerToRename = nil
                    }.buttonStyle(.borderedProminent)
                }
            }.padding(24).frame(width: 460)
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 18) {
            HStack(alignment: .top, spacing: 18) {
                VStack(alignment: .leading, spacing: 8) {
                    TextField("Meeting title", text: $title)
                        .textFieldStyle(.plain)
                        .font(.system(.largeTitle, design: .rounded, weight: .bold))
                        .onSubmit { app.rename(meeting, title: title) }
                    HStack(spacing: 12) {
                        Label(meeting.startedAt.formatted(date: .long, time: .shortened), systemImage: "calendar")
                        Label(meeting.duration.formattedDuration, systemImage: "clock")
                        if let engine = meeting.transcriptionEngine {
                            Label(engine, systemImage: "waveform.badge.magnifyingglass")
                        }
                        if let processingTime = meeting.transcriptionProcessingTime {
                            Label(String(format: "%.1fs processing", processingTime), systemImage: "gauge.with.dots.needle.33percent")
                        }
                        Label("Private on this Mac", systemImage: "lock.fill")
                    }
                    .font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                LeetimMark(size: 36)
            }

            HStack(spacing: 10) {
                Button { app.copyTranscript(meeting) } label: { Label("Copy", systemImage: "doc.on.doc") }
                    .buttonStyle(.borderedProminent).tint(.cyan)
                Menu {
                    Button("Meeting minutes PDF") { app.exportPDF(meeting, includeTranscript: false) }
                    Button("Full report + transcript PDF") { app.exportPDF(meeting, includeTranscript: true) }
                    Divider()
                    Button("Markdown document") { app.exportTranscript(meeting, asMarkdown: true) }
                    Button("Plain text document") { app.exportTranscript(meeting, asMarkdown: false) }
                } label: { Label("Export", systemImage: "square.and.arrow.up") }
                .menuStyle(.borderlessButton)
                Button { app.reveal(meeting) } label: { Label("Files", systemImage: "folder") }
                Button { showingRetranscriptionConfirmation = true } label: {
                    Label("Re-transcribe", systemImage: "arrow.clockwise")
                }
                .disabled(isTranscribing)
                Spacer()
                Button(role: .destructive) { app.delete(meeting) } label: { Label("Delete", systemImage: "trash") }
            }
        }
        .padding(22)
        .background(
            LinearGradient(colors: [.cyan.opacity(0.16), .blue.opacity(0.08), .clear], startPoint: .topLeading, endPoint: .bottomTrailing),
            in: RoundedRectangle(cornerRadius: 22)
        )
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(.white.opacity(0.08)))
    }

    private var isTranscribing: Bool {
        if case .transcribing = meeting.transcriptionState { return true }
        return false
    }

    private var overviewDashboard: some View {
        let analytics = MeetingAnalytics(meeting: meeting)
        return VStack(alignment: .leading, spacing: 16) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(meeting.insights?.headline ?? "Meeting intelligence").font(.title2.bold())
                    Text(meeting.insights?.meetingType ?? "Generate the briefing to identify this meeting")
                        .font(.subheadline).foregroundStyle(.secondary)
                }
                Spacer()
                Button {
                    app.generateInsights(for: meeting)
                } label: {
                    if app.summarizingMeetingIDs.contains(meeting.id) {
                        HStack { ProgressView().controlSize(.small); Text("Summarizing…") }
                    } else {
                        Label(meeting.insights == nil ? "Generate AI overview" : "Refresh overview", systemImage: "sparkles")
                    }
                }
                .buttonStyle(.borderedProminent)
                .tint(.mint)
                .disabled(meeting.transcript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty || app.summarizingMeetingIDs.contains(meeting.id))
            }

            LazyVGrid(columns: [GridItem(.adaptive(minimum: 128), spacing: 10)], alignment: .leading, spacing: 10) {
                metric("Duration", meeting.duration.formattedDuration, icon: "clock")
                metric("Speakers", analytics.speakers.count.formatted(), icon: "person.3")
                metric("Words", analytics.wordCount.formatted(), icon: "text.word.spacing")
                metric("Turns", analytics.speakerTurns.formatted(), icon: "person.2")
                metric("Interruptions", analytics.interruptions.formatted(), icon: "waveform.badge.exclamationmark")
                metric("Filler words", analytics.fillerWords.formatted(), icon: "ellipsis.bubble")
            }

            HStack(alignment: .top, spacing: 16) {
                VStack(alignment: .leading, spacing: 14) {
                    Label("Executive brief", systemImage: "text.alignleft").font(.headline)
                    if let insights = meeting.insights {
                        Text(insights.overview).font(.body).lineSpacing(5).textSelection(.enabled)
                        if let outcome = insights.keyOutcome, !outcome.isEmpty {
                            VStack(alignment: .leading, spacing: 5) {
                                Text("KEY OUTCOME").font(.caption2.bold()).tracking(1.2).foregroundStyle(.mint)
                                Text(outcome).font(.headline)
                            }.padding(13).frame(maxWidth: .infinity, alignment: .leading)
                                .background(.mint.opacity(0.08), in: RoundedRectangle(cornerRadius: 12))
                        }
                    } else {
                        Text("Generate a private overview to understand what happened, what was decided and what needs to happen next.")
                            .foregroundStyle(.secondary)
                    }
                }
                .padding(20).frame(maxWidth: .infinity, minHeight: 230, alignment: .topLeading)
                .background(.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 18))

                VStack(alignment: .leading, spacing: 12) {
                    Label("Speaker participation", systemImage: "chart.bar.xaxis").font(.headline)
                    if analytics.speakers.isEmpty {
                        Text("Speaker data will appear after diarization.").foregroundStyle(.secondary)
                    } else {
                        Chart(analytics.speakers.prefix(8)) { speaker in
                            BarMark(x: .value("Share", speaker.share), y: .value("Speaker", speaker.name))
                                .foregroundStyle(.mint.gradient)
                                .annotation(position: .trailing) { Text("\(speaker.share)%").font(.caption2) }
                        }
                        .chartXAxis { AxisMarks(position: .bottom) }
                        .frame(height: max(150, CGFloat(analytics.speakers.prefix(8).count) * 34))
                    }
                }
                .padding(20).frame(maxWidth: .infinity, minHeight: 230, alignment: .topLeading)
                .background(.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 18))
            }

            if let insights = meeting.insights {
                HStack(alignment: .top, spacing: 16) {
                    insightPanel("Topics discussed", values: insights.topics, icon: "tag")
                    insightPanel("Decisions", values: insights.decisions, icon: "checkmark.seal")
                    insightPanel("Action items", values: insights.actionItems, icon: "checklist")
                }
                Text("Generated \(insights.generatedAt.formatted(date: .abbreviated, time: .shortened)) · \(insights.provider)")
                    .font(.caption2).foregroundStyle(.tertiary)
            }
        }
        .padding(22)
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 22))
        .overlay(RoundedRectangle(cornerRadius: 22).stroke(.white.opacity(0.08)))
    }

    private func insightPanel(_ title: String, values: [String], icon: String) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            Label(title, systemImage: icon).font(.headline)
            if values.isEmpty { Text("None explicitly recorded").foregroundStyle(.secondary) }
            ForEach(values, id: \.self) { Text("•  \($0)").textSelection(.enabled) }
        }
        .padding(18).frame(maxWidth: .infinity, minHeight: 130, alignment: .topLeading)
        .background(.white.opacity(0.04), in: RoundedRectangle(cornerRadius: 16))
    }

    private func metric(_ title: String, _ value: String, icon: String) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            Label(title, systemImage: icon).font(.caption).foregroundStyle(.secondary)
            Text(value).font(.headline).monospacedDigit()
        }
        .padding(.horizontal, 14).padding(.vertical, 11)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.white.opacity(0.045), in: RoundedRectangle(cornerRadius: 12))
    }

    private func insightSection(_ title: String, values: [String], icon: String) -> some View {
        VStack(alignment: .leading, spacing: 7) {
            Label(title, systemImage: icon).font(.headline)
            ForEach(values, id: \.self) { value in
                Text("•  \(value)").textSelection(.enabled)
            }
        }
    }

    @ViewBuilder private var transcriptContent: some View {
        switch meeting.transcriptionState {
        case .pending:
            statusCard("Waiting to transcribe", icon: "clock")
        case .transcribing:
            HStack(spacing: 14) {
                ProgressView().controlSize(.small)
                VStack(alignment: .leading) {
                    Text("Building your transcript").font(.headline)
                    Text("Recognising names, timestamps and speaker turns locally…").foregroundStyle(.secondary)
                }
            }
            .padding(22).frame(maxWidth: .infinity, alignment: .leading)
            .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 18))
        case .failed(let message):
            VStack(spacing: 12) {
                Image(systemName: "exclamationmark.triangle.fill").font(.largeTitle).foregroundStyle(.orange)
                Text("Transcription failed").font(.title3.bold())
                Text(message).foregroundStyle(.secondary).multilineTextAlignment(.center)
                Button("Retry transcription") { app.retryTranscription(meeting) }.buttonStyle(.borderedProminent)
            }
            .padding(30).frame(maxWidth: .infinity)
            .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 18))
        case .complete:
            if let segments = meeting.transcriptSegments, !segments.isEmpty {
                ForEach(segments) { segment in
                    TranscriptTurnCard(segment: segment, onSave: { corrected in
                        app.correctSegment(meeting, segmentID: segment.id, text: corrected)
                    }, onRenameSpeaker: {
                        speakerToRename = segment.displaySpeaker
                        speakerNameDraft = segment.displaySpeaker
                    })
                }
            } else {
                Text(meeting.transcript)
                    .font(.system(.body, design: .rounded)).lineSpacing(7).textSelection(.enabled)
                    .padding(24).frame(maxWidth: .infinity, alignment: .leading)
                    .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 18))
            }
        }
    }

    private func statusCard(_ text: String, icon: String) -> some View {
        Label(text, systemImage: icon)
            .font(.headline).padding(28).frame(maxWidth: .infinity)
            .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 18))
    }
}

private struct TranscriptTurnCard: View {
    let segment: TranscriptSegment
    let onSave: (String) -> Void
    let onRenameSpeaker: () -> Void
    @State private var isEditing = false
    @State private var draft = ""

    private var accent: Color { segment.speaker == .you ? .cyan : .mint }

    var body: some View {
        HStack(alignment: .top, spacing: 14) {
            ZStack {
                Circle().fill(accent.opacity(0.16))
                Image(systemName: segment.speaker == .you ? "person.fill" : "person.2.fill").foregroundStyle(accent)
            }
            .frame(width: 38, height: 38)
            VStack(alignment: .leading, spacing: 9) {
                HStack(spacing: 8) {
                    Text(segment.displaySpeaker).font(.headline)
                    Text(segment.timestamp).font(.caption.monospacedDigit()).foregroundStyle(.secondary)
                    if segment.overlapsAnotherSpeaker {
                        Label("Interruption", systemImage: "arrow.triangle.branch").foregroundStyle(.orange)
                            .font(.caption.bold())
                    }
                    if !segment.fillerWords.isEmpty {
                        Text("Filler: \(segment.fillerWords.joined(separator: ", "))")
                            .font(.caption).foregroundStyle(.purple)
                    }
                    Spacer()
                    Button {
                        draft = segment.text
                        isEditing = true
                    } label: {
                        Label("Correct", systemImage: "pencil")
                    }
                    .buttonStyle(.borderless)
                    Button(action: onRenameSpeaker) { Label("Name speaker", systemImage: "person.text.rectangle") }
                        .buttonStyle(.borderless)
                }
                Text(segment.text)
                    .font(.system(.body, design: .rounded)).lineSpacing(5).textSelection(.enabled)
            }
        }
        .padding(18)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(.thinMaterial, in: RoundedRectangle(cornerRadius: 18))
        .overlay(alignment: .leading) { Capsule().fill(accent).frame(width: 3).padding(.vertical, 14) }
        .sheet(isPresented: $isEditing) {
            VStack(alignment: .leading, spacing: 16) {
                Text("Correct caption at \(segment.timestamp)").font(.title2.bold())
                TextEditor(text: $draft)
                    .font(.body).frame(minHeight: 150)
                    .padding(8).background(.quaternary, in: RoundedRectangle(cornerRadius: 10))
                Text("The original machine transcript remains in transcript.raw.txt.")
                    .font(.caption).foregroundStyle(.secondary)
                HStack {
                    Spacer()
                    Button("Cancel") { isEditing = false }
                    Button("Save correction") {
                        onSave(draft)
                        isEditing = false
                    }
                    .buttonStyle(.borderedProminent)
                }
            }
            .padding(24).frame(width: 560)
        }
    }
}

private extension TimeInterval {
    var formattedDuration: String {
        let value = Int(self)
        return value >= 3_600
            ? String(format: "%d:%02d:%02d", value / 3_600, (value % 3_600) / 60, value % 60)
            : String(format: "%d:%02d", value / 60, value % 60)
    }
}
