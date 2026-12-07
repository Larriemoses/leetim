import AVFoundation
import Foundation

enum AudioMixer {
    enum MixerError: LocalizedError {
        case noAudioTracks
        case exportUnavailable

        var errorDescription: String? {
            switch self {
            case .noAudioTracks: "No usable microphone or system-audio track was found."
            case .exportUnavailable: "The combined meeting-audio exporter could not be created."
            }
        }
    }

    static func combinedAudioURL(for audioURL: URL) -> URL {
        audioURL.deletingLastPathComponent().appending(path: "combined-audio.m4a")
    }

    static func prepareMeetingAudio(from selectedAudioURL: URL) async throws -> URL {
        let folder = selectedAudioURL.deletingLastPathComponent()
        let systemURL = folder.appending(path: "system-audio.m4a")
        let microphoneURL = folder.appending(path: "microphone-audio.m4a")
        let combinedURL = combinedAudioURL(for: selectedAudioURL)

        if FileManager.default.fileExists(atPath: combinedURL.path) { return combinedURL }

        let available = [systemURL, microphoneURL].filter {
            FileManager.default.fileExists(atPath: $0.path) && fileSize(at: $0) > 1_024
        }
        guard !available.isEmpty else { throw MixerError.noAudioTracks }
        guard available.count > 1 else { return available[0] }

        let composition = AVMutableComposition()
        var insertedTrack = false

        for url in available {
            let asset = AVURLAsset(url: url)
            guard let sourceTrack = try await asset.loadTracks(withMediaType: .audio).first else { continue }
            let duration = try await asset.load(.duration)
            guard let destinationTrack = composition.addMutableTrack(
                withMediaType: .audio,
                preferredTrackID: kCMPersistentTrackID_Invalid
            ) else { continue }
            try destinationTrack.insertTimeRange(
                CMTimeRange(start: .zero, duration: duration),
                of: sourceTrack,
                at: .zero
            )
            insertedTrack = true
        }

        guard insertedTrack else { throw MixerError.noAudioTracks }
        guard let exporter = AVAssetExportSession(asset: composition, presetName: AVAssetExportPresetAppleM4A) else {
            throw MixerError.exportUnavailable
        }
        try await exporter.export(to: combinedURL, as: .m4a)
        return combinedURL
    }

    private static func fileSize(at url: URL) -> Int64 {
        let values = try? url.resourceValues(forKeys: [.fileSizeKey])
        return Int64(values?.fileSize ?? 0)
    }
}
