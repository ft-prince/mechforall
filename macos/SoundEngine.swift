import AVFoundation

private let VOICE_POOL_SIZE = 24 // simultaneous sounds before the oldest gets cut
private let VELOCITY_JITTER: ClosedRange<Float> = 0.85...1.0

/// Plays short mono buffers through a pool of voices: player -> varispeed (pitch wobble) -> mixer.
final class SoundEngine {
    private let engine = AVAudioEngine()
    private let format = AVAudioFormat(standardFormatWithSampleRate: SAMPLE_RATE, channels: 1)!
    private var voices: [(player: AVAudioPlayerNode, speed: AVAudioUnitVarispeed)] = []
    private var nextVoice = 0
    private var cache: [String: AVAudioPCMBuffer] = [:]

    init() {
        for _ in 0..<VOICE_POOL_SIZE {
            let player = AVAudioPlayerNode(), speed = AVAudioUnitVarispeed()
            engine.attach(player)
            engine.attach(speed)
            engine.connect(player, to: speed, format: format)
            engine.connect(speed, to: engine.mainMixerNode, format: format)
            voices.append((player, speed))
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

    /// `key` identifies the sound; `render` only runs on a cache miss.
    func play(_ key: String, volume: Float, wobble: Float, render: () -> [Float]) {
        if !engine.isRunning { start() }
        guard engine.isRunning, let buffer = buffer(key, render) else { return }
        let voice = voices[nextVoice]
        nextVoice = (nextVoice + 1) % voices.count
        voice.player.volume = volume * Float.random(in: VELOCITY_JITTER)
        voice.speed.rate = wobble > 0 ? 1 + Float.random(in: -wobble...wobble) : 1
        voice.player.scheduleBuffer(buffer, at: nil, options: .interrupts)
        if !voice.player.isPlaying { voice.player.play() }
    }

    private func buffer(_ key: String, _ render: () -> [Float]) -> AVAudioPCMBuffer? {
        if let hit = cache[key] { return hit }
        let samples = render()
        guard !samples.isEmpty, let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return nil }
        buf.frameLength = buf.frameCapacity
        samples.withUnsafeBufferPointer { buf.floatChannelData![0].update(from: $0.baseAddress!, count: samples.count) }
        cache[key] = buf
        return buf
    }
}
