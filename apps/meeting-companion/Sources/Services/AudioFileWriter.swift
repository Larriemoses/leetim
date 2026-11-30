import AVFoundation
import CoreMedia
import Foundation

final class AudioFileWriter: @unchecked Sendable {
    private let writer: AVAssetWriter
    private let input: AVAssetWriterInput
    private var started = false
    private let lock = NSLock()

    init(url: URL) throws {
        writer = try AVAssetWriter(outputURL: url, fileType: .m4a)
        input = AVAssetWriterInput(mediaType: .audio, outputSettings: [
            AVFormatIDKey: kAudioFormatMPEG4AAC,
            AVSampleRateKey: 48_000,
            AVNumberOfChannelsKey: 2,
            AVEncoderBitRateKey: 128_000,
        ])
        input.expectsMediaDataInRealTime = true
        guard writer.canAdd(input) else { throw MeetingCaptureError.audioWriterUnavailable }
        writer.add(input)
    }

    func append(_ sampleBuffer: CMSampleBuffer) {
        lock.lock(); defer { lock.unlock() }
        guard CMSampleBufferDataIsReady(sampleBuffer) else { return }
        if !started {
            guard writer.startWriting() else { return }
            writer.startSession(atSourceTime: sampleBuffer.presentationTimeStamp)
            started = true
        }
        if input.isReadyForMoreMediaData { input.append(sampleBuffer) }
    }

    func finish() async {
        let shouldFinish = lock.withLock {
            if started { input.markAsFinished() }
            return started
        }
        guard shouldFinish else { return }
        await writer.finishWriting()
    }
}
