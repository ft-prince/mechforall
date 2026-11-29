import AVFoundation

private let VOICE_POOL_SIZE = 24 // simultaneous keystrokes before the oldest gets cut
private let VELOCITY_JITTER: ClosedRange<Float> = 0.85...1.0

final class SoundEngine {
    private let engine = AVAudioEngine()
    private let format = AVAudioFormat(standardFormatWithSampleRate: SAMPLE_RATE, channels: 1)!
    private var voices: [AVAudioPlayerNode] = []
    private var nextVoice = 0
    private var cache: [String: AVAudioPCMBuffer] = [:]

    init() {
        for _ in 0..<VOICE_POOL_SIZE {
            let node = AVAudioPlayerNode()
            engine.attach(node)
            engine.connect(node, to: engine.mainMixerNode, format: format)
            voices.append(node)
        }
        // Headphones plugged / AirPods connected: engine stops, restart it on the new device.
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            self?.start()
        }
        start()
    }

    private func start() {
        do { try engine.start() } catch { NSLog("MechForAll: audio engine failed to start: \(error)") }
    }

    func play(_ recipe: Recipe, keyCode: Int, isDown: Bool, volume: Float) {
        if !engine.isRunning { start() }
        guard engine.isRunning, let buffer = buffer(recipe, keyCode: keyCode, isDown: isDown) else { return }
        let voice = voices[nextVoice]
        nextVoice = (nextVoice + 1) % voices.count
        voice.volume = volume * Float.random(in: VELOCITY_JITTER)
        voice.scheduleBuffer(buffer, at: nil, options: .interrupts)
        if !voice.isPlaying { voice.play() }
    }

    private func buffer(_ recipe: Recipe, keyCode: Int, isDown: Bool) -> AVAudioPCMBuffer? {
        let cls = keyClass(for: keyCode), v = variant(for: keyCode)
        let key = "\(recipe.id)/\(cls)/\(isDown)/\(v)"
        if let hit = cache[key] { return hit }
        let samples = synthesize(recipe, keyClass: cls, isDown: isDown, variant: v)
        guard let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return nil }
        buf.frameLength = buf.frameCapacity
        samples.withUnsafeBufferPointer { buf.floatChannelData![0].update(from: $0.baseAddress!, count: samples.count) }
        cache[key] = buf
        return buf
    }
}
