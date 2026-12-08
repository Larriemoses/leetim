import SwiftUI

struct LeetimMark: View {
    var size: CGFloat = 34

    var body: some View {
        HStack(alignment: .center, spacing: size * 0.07) {
            Text("e")
                .font(.system(size: size, weight: .semibold, design: .rounded))
                .foregroundStyle(.white)
            VStack(spacing: size * 0.08) {
                Capsule().fill(Color(red: 1, green: 0.31, blue: 0.35))
                Capsule().fill(Color(red: 0.13, green: 0.68, blue: 0.95))
                Capsule().fill(Color(red: 0.08, green: 0.78, blue: 0.51))
            }
            .frame(width: size * 0.58, height: size * 0.72)
        }
        .accessibilityLabel("Leetim")
    }
}

struct LeetimWordmark: View {
    var compact = false

    var body: some View {
        HStack(spacing: 10) {
            LeetimMark(size: compact ? 22 : 30)
            if !compact {
                VStack(alignment: .leading, spacing: 1) {
                    Text("leetim").font(.system(.title2, design: .rounded, weight: .bold))
                    Text("Meeting Companion").font(.caption).foregroundStyle(.secondary)
                }
            }
        }
    }
}

struct RecordingPulse: View {
    @State private var expanded = false

    var body: some View {
        ZStack {
            Circle().fill(.red.opacity(0.18)).frame(width: expanded ? 28 : 12)
            Circle().fill(.red).frame(width: 9, height: 9)
        }
        .animation(.easeOut(duration: 1.1).repeatForever(autoreverses: false), value: expanded)
        .onAppear { expanded = true }
    }
}
