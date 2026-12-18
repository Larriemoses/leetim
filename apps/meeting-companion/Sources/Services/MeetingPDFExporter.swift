import AppKit
import CoreGraphics
import Foundation

enum MeetingPDFExporter {
    static func write(_ meeting: MeetingRecord, to url: URL, includeTranscript: Bool) throws {
        var box = CGRect(x: 0, y: 0, width: 595, height: 842)
        guard let consumer = CGDataConsumer(url: url as CFURL),
              let context = CGContext(consumer: consumer, mediaBox: &box, nil) else {
            throw CocoaError(.fileWriteUnknown)
        }
        let analytics = MeetingAnalytics(meeting: meeting)
        context.beginPDFPage(nil)
        drawCover(meeting, analytics: analytics, context: context, page: box)
        context.endPDFPage()
        if includeTranscript { drawTranscript(meeting, context: context, page: box) }
        context.closePDF()
    }

    private static func drawCover(_ meeting: MeetingRecord, analytics: MeetingAnalytics, context: CGContext, page: CGRect) {
        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
        let margin: CGFloat = 46
        let width = page.width - margin * 2
        fill(NSColor(calibratedRed: 0.055, green: 0.065, blue: 0.08, alpha: 1), rect: page)
        fill(.systemTeal, rect: CGRect(x: margin, y: page.height - 63, width: 42, height: 4))

        var y = page.height - 102
        draw("LEETIM  /  MEETING BRIEF", at: CGRect(x: margin, y: y, width: width, height: 20), font: .monospacedSystemFont(ofSize: 10, weight: .semibold), color: .systemTeal)
        y -= 58
        draw(meeting.insights?.headline ?? meeting.title, at: CGRect(x: margin, y: y, width: width, height: 80), font: .systemFont(ofSize: 29, weight: .bold), color: .white)
        y -= 32
        let metadata = "\(meeting.startedAt.formatted(date: .long, time: .shortened))  •  \(duration(meeting.duration))  •  \(analytics.speakers.count) speaker\(analytics.speakers.count == 1 ? "" : "s")"
        draw(metadata, at: CGRect(x: margin, y: y, width: width, height: 22), font: .systemFont(ofSize: 11, weight: .medium), color: .lightGray)
        y -= 52
        if let type = meeting.insights?.meetingType, !type.isEmpty {
            draw(type.uppercased(), at: CGRect(x: margin, y: y, width: width, height: 18), font: .monospacedSystemFont(ofSize: 9, weight: .semibold), color: .systemTeal)
            y -= 24
        }
        let overview = meeting.insights?.overview ?? "Generate an AI overview in Leetim to include an executive briefing, decisions and action items in this report."
        draw(overview, at: CGRect(x: margin, y: y - 90, width: width, height: 100), font: .systemFont(ofSize: 13), color: .white)
        y -= 122

        let metrics = [("WORDS", "\(analytics.wordCount)"), ("TURNS", "\(analytics.speakerTurns)"), ("INTERRUPTIONS", "\(analytics.interruptions)"), ("FILLERS", "\(analytics.fillerWords)")]
        let metricWidth = (width - 24) / 4
        for (index, item) in metrics.enumerated() {
            let x = margin + CGFloat(index) * (metricWidth + 8)
            fill(NSColor.white.withAlphaComponent(0.06), rect: CGRect(x: x, y: y - 48, width: metricWidth, height: 54))
            draw(item.0, at: CGRect(x: x + 10, y: y - 3, width: metricWidth - 20, height: 14), font: .monospacedSystemFont(ofSize: 7, weight: .medium), color: .gray)
            draw(item.1, at: CGRect(x: x + 10, y: y - 29, width: metricWidth - 20, height: 22), font: .systemFont(ofSize: 16, weight: .bold), color: .white)
        }
        y -= 83
        draw("SPEAKER PARTICIPATION", at: CGRect(x: margin, y: y, width: width, height: 18), font: .monospacedSystemFont(ofSize: 9, weight: .semibold), color: .systemTeal)
        y -= 23
        for speaker in analytics.speakers.prefix(6) {
            draw("\(speaker.name)  \(speaker.share)%", at: CGRect(x: margin, y: y, width: 170, height: 16), font: .systemFont(ofSize: 10, weight: .medium), color: .white)
            fill(NSColor.white.withAlphaComponent(0.08), rect: CGRect(x: margin + 175, y: y + 2, width: width - 175, height: 9))
            fill(.systemTeal, rect: CGRect(x: margin + 175, y: y + 2, width: (width - 175) * CGFloat(speaker.share) / 100, height: 9))
            y -= 21
        }
        y -= 8
        y = section("DECISIONS", values: meeting.insights?.decisions ?? [], y: y, margin: margin, width: width)
        _ = section("ACTION ITEMS", values: meeting.insights?.actionItems ?? [], y: y - 8, margin: margin, width: width)
        draw("Generated locally by Leetim Meeting Companion", at: CGRect(x: margin, y: 26, width: width, height: 16), font: .systemFont(ofSize: 8), color: .gray)
        NSGraphicsContext.restoreGraphicsState()
    }

    private static func drawTranscript(_ meeting: MeetingRecord, context: CGContext, page: CGRect) {
        let chunks = transcriptChunks(meeting.transcript, maxCharacters: 3_200)
        for (index, chunk) in chunks.enumerated() {
            context.beginPDFPage(nil)
            NSGraphicsContext.saveGraphicsState()
            NSGraphicsContext.current = NSGraphicsContext(cgContext: context, flipped: false)
            fill(.white, rect: page)
            draw("\(meeting.title)  /  TRANSCRIPT \(index + 1) OF \(chunks.count)", at: CGRect(x: 42, y: page.height - 48, width: page.width - 84, height: 18), font: .monospacedSystemFont(ofSize: 8, weight: .semibold), color: .darkGray)
            draw(chunk, at: CGRect(x: 42, y: 45, width: page.width - 84, height: page.height - 112), font: .systemFont(ofSize: 10.5), color: .black)
            NSGraphicsContext.restoreGraphicsState()
            context.endPDFPage()
        }
    }

    private static func section(_ title: String, values: [String], y: CGFloat, margin: CGFloat, width: CGFloat) -> CGFloat {
        draw(title, at: CGRect(x: margin, y: y, width: width, height: 18), font: .monospacedSystemFont(ofSize: 9, weight: .semibold), color: .systemTeal)
        var next = y - 21
        for value in values.prefix(4) {
            draw("• \(value)", at: CGRect(x: margin, y: next - 22, width: width, height: 28), font: .systemFont(ofSize: 10), color: .white)
            next -= 27
        }
        if values.isEmpty {
            draw("None explicitly recorded.", at: CGRect(x: margin, y: next, width: width, height: 18), font: .systemFont(ofSize: 10), color: .gray)
            next -= 21
        }
        return next
    }

    private static func transcriptChunks(_ text: String, maxCharacters: Int) -> [String] {
        guard !text.isEmpty else { return ["No transcript available."] }
        var chunks: [String] = []
        var remaining = text[...]
        while !remaining.isEmpty {
            let end = remaining.index(remaining.startIndex, offsetBy: min(maxCharacters, remaining.count))
            var split = end
            if end < remaining.endIndex, let newline = remaining[..<end].lastIndex(of: "\n") { split = remaining.index(after: newline) }
            chunks.append(String(remaining[..<split]))
            remaining = remaining[split...]
        }
        return chunks
    }

    private static func draw(_ text: String, at rect: CGRect, font: NSFont, color: NSColor) {
        (text as NSString).draw(in: rect, withAttributes: [.font: font, .foregroundColor: color])
    }

    private static func fill(_ color: NSColor, rect: CGRect) { color.setFill(); NSBezierPath(rect: rect).fill() }

    private static func duration(_ value: TimeInterval) -> String {
        let seconds = Int(value)
        return seconds >= 3_600 ? "\(seconds / 3_600)h \((seconds % 3_600) / 60)m" : "\(max(1, seconds / 60))m"
    }
}
