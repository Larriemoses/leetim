import Foundation

/// UI-facing transcript state shared by every platform capture adapter.
/// A streaming Whisper engine may revise the last provisional segment, while
/// confirmed segments remain stable and become the post-meeting transcript.
@MainActor
final class LiveTranscriptBuffer: ObservableObject {
    @Published private(set) var segments: [LiveTranscriptSegment] = []
    @Published private(set) var isListening = false

    var confirmedText: String {
        segments
            .filter { $0.state != .provisional }
            .map(\.text)
            .joined(separator: "\n")
    }

    func begin() {
        segments = []
        isListening = true
    }

    func updateProvisional(_ text: String, at elapsed: TimeInterval) {
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        if let index = segments.lastIndex(where: { $0.state == .provisional }) {
            segments[index].text = text
            segments[index].endedAt = elapsed
        } else {
            segments.append(.init(text: text, startedAt: elapsed, endedAt: elapsed))
        }
    }

    func confirm(_ text: String, from start: TimeInterval, to end: TimeInterval) {
        segments.removeAll { $0.state == .provisional }
        guard !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty else { return }
        segments.append(.init(text: text, startedAt: start, endedAt: end, state: .confirmed))
    }

    func finish() {
        isListening = false
    }
}
