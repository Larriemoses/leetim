import AppKit
import AVFoundation
import CoreGraphics
import CoreMedia
import Foundation
@preconcurrency import ScreenCaptureKit

enum CapturePermissionState: String, Sendable {
    case notRequested
    case granted
    case denied

    var label: String {
        switch self {
        case .notRequested: "Not requested"
        case .granted: "Granted"
        case .denied: "Needs attention"
        }
    }
}

enum MeetingCaptureError: LocalizedError {
    case consentRequired
    case screenPermissionRequired
    case microphonePermissionRequired
    case noDisplay
    case audioWriterUnavailable

    var errorDescription: String? {
        switch self {
        case .consentRequired: "Recording consent must be confirmed."
        case .screenPermissionRequired: "Enable Screen & System Audio Recording for Leetim in System Settings → Privacy & Security."
        case .microphonePermissionRequired: "Enable Microphone access for Leetim in System Settings → Privacy & Security."
        case .noDisplay: "No display is available for system-audio capture."
        case .audioWriterUnavailable: "The audio recording pipeline could not be created."
        }
    }
}

@MainActor
final class MeetingCaptureService: NSObject, ObservableObject {
    @Published private(set) var isRecording = false
    @Published private(set) var startedAt: Date?
    @Published private(set) var elapsed: TimeInterval = 0
    @Published private(set) var screenPermission: CapturePermissionState = .notRequested
    @Published private(set) var microphonePermission: CapturePermissionState = .notRequested

    var onRecordingFinished: ((MeetingRecord) -> Void)?

    private var stream: SCStream?
    private var streamOutput: CaptureOutput?
    private var systemWriter: AudioFileWriter?
    private var microphoneWriter: AudioFileWriter?
    private var timer: Timer?
    private var sessionFolder: URL?

    override init() {
        super.init()
        refreshPermissions()
    }

    func refreshPermissions() {
        if CGPreflightScreenCaptureAccess() {
            screenPermission = .granted
        } else {
            screenPermission = UserDefaults.standard.bool(forKey: "screenCapturePermissionRequested") ? .denied : .notRequested
        }
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: microphonePermission = .granted
        case .notDetermined: microphonePermission = .notRequested
        default: microphonePermission = .denied
        }
    }

    func openPrivacySettings() {
        guard let url = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture") else { return }
        NSWorkspace.shared.open(url)
    }

    func start() async throws {
        guard !isRecording else { return }
        refreshPermissions()
        if screenPermission == .notRequested {
            UserDefaults.standard.set(true, forKey: "screenCapturePermissionRequested")
            guard CGRequestScreenCaptureAccess() else {
                refreshPermissions()
                throw MeetingCaptureError.screenPermissionRequired
            }
            refreshPermissions()
        }
        guard screenPermission == .granted else { throw MeetingCaptureError.screenPermissionRequired }
        guard await requestMicrophonePermission() else { throw MeetingCaptureError.microphonePermissionRequired }

        let content = try await SCShareableContent.excludingDesktopWindows(false, onScreenWindowsOnly: false)
        guard let display = content.displays.first else { throw MeetingCaptureError.noDisplay }
        let folder = try MeetingStore.makeSessionFolder(startedAt: Date())
        let systemURL = folder.appending(path: "system-audio.m4a")
        let microphoneURL = folder.appending(path: "microphone-audio.m4a")
        let systemWriter = try AudioFileWriter(url: systemURL)
        let microphoneWriter = try AudioFileWriter(url: microphoneURL)
        let output = CaptureOutput(systemWriter: systemWriter, microphoneWriter: microphoneWriter)

        let ownApplication = content.applications.first { $0.bundleIdentifier == Bundle.main.bundleIdentifier }
        let filter = SCContentFilter(display: display, excludingApplications: ownApplication.map { [$0] } ?? [], exceptingWindows: [])
        let configuration = SCStreamConfiguration()
        configuration.capturesAudio = true
        configuration.captureMicrophone = true
        configuration.excludesCurrentProcessAudio = true
        configuration.sampleRate = 48_000
        configuration.channelCount = 2
        configuration.width = 2
        configuration.height = 2
        configuration.minimumFrameInterval = CMTime(value: 1, timescale: 1)

        let stream = SCStream(filter: filter, configuration: configuration, delegate: output)
        try stream.addStreamOutput(output, type: .audio, sampleHandlerQueue: output.systemQueue)
        try stream.addStreamOutput(output, type: .microphone, sampleHandlerQueue: output.microphoneQueue)
        try await stream.startCapture()

        self.stream = stream
        self.streamOutput = output
        self.systemWriter = systemWriter
        self.microphoneWriter = microphoneWriter
        self.sessionFolder = folder
        startedAt = Date()
        elapsed = 0
        isRecording = true
        timer = Timer.scheduledTimer(withTimeInterval: 1, repeats: true) { [weak self] _ in
            Task { @MainActor in
                guard let self, let startedAt = self.startedAt else { return }
                self.elapsed = Date().timeIntervalSince(startedAt)
            }
        }
    }

    func stop() async {
        guard isRecording, let startedAt, let folder = sessionFolder else { return }
        timer?.invalidate(); timer = nil
        try? await stream?.stopCapture()
        await systemWriter?.finish()
        await microphoneWriter?.finish()

        let endedAt = Date()
        let preferredAudio = folder.appending(path: "system-audio.m4a")
        let record = MeetingRecord(
            id: UUID(), title: "Meeting \(startedAt.formatted(date: .abbreviated, time: .shortened))",
            startedAt: startedAt, endedAt: endedAt, folderPath: folder.path,
            audioFilename: preferredAudio.lastPathComponent, transcript: "", transcriptionState: .pending
        )

        stream = nil; streamOutput = nil; systemWriter = nil; microphoneWriter = nil; sessionFolder = nil
        self.startedAt = nil; elapsed = 0; isRecording = false
        onRecordingFinished?(record)
    }

    private func requestMicrophonePermission() async -> Bool {
        let granted: Bool
        switch AVCaptureDevice.authorizationStatus(for: .audio) {
        case .authorized: granted = true
        case .notDetermined: granted = await AVCaptureDevice.requestAccess(for: .audio)
        default: granted = false
        }
        refreshPermissions()
        return granted
    }
}

private final class CaptureOutput: NSObject, SCStreamOutput, SCStreamDelegate, @unchecked Sendable {
    let systemQueue = DispatchQueue(label: "com.leetim.meetings.system-audio")
    let microphoneQueue = DispatchQueue(label: "com.leetim.meetings.microphone-audio")
    private let systemWriter: AudioFileWriter
    private let microphoneWriter: AudioFileWriter

    init(systemWriter: AudioFileWriter, microphoneWriter: AudioFileWriter) {
        self.systemWriter = systemWriter
        self.microphoneWriter = microphoneWriter
    }

    func stream(_ stream: SCStream, didOutputSampleBuffer sampleBuffer: CMSampleBuffer, of type: SCStreamOutputType) {
        switch type {
        case .audio: systemWriter.append(sampleBuffer)
        case .microphone: microphoneWriter.append(sampleBuffer)
        default: break
        }
    }
}
