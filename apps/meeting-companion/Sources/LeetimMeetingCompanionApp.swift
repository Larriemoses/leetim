import SwiftUI

@main
struct LeetimMeetingCompanionApp: App {
    @StateObject private var appModel = AppModel()

    var body: some Scene {
        MenuBarExtra {
            MenuBarView()
                .environmentObject(appModel)
        } label: {
            Label(appModel.capture.isRecording ? "Leetim is recording" : "Leetim Meeting Companion",
                  systemImage: appModel.capture.isRecording ? "record.circle.fill" : "waveform.badge.mic")
        }
        .menuBarExtraStyle(.window)

        WindowGroup("Leetim Meeting Companion", id: "main") {
            MeetingLibraryView()
                .environmentObject(appModel)
                .frame(minWidth: 860, minHeight: 600)
        }
        .defaultSize(width: 1040, height: 720)

        Settings {
            SettingsView()
                .environmentObject(appModel)
                .frame(width: 620, height: 560)
        }
    }
}
