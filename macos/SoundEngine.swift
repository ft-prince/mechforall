import AVFoundation
import CoreAudio

private let VOICE_POOL_SIZE = 24 // simultaneous sounds before the oldest gets cut
private let VELOCITY_JITTER: ClosedRange<Float> = 0.85...1.0
private let LOW_LATENCY_FRAMES: UInt32 = 128 // ~3 ms at 44.1 kHz; the device may round up
private let MAX_ROOM_WET: Float = 30
/// A running engine keeps the audio device busy and stops the Mac from idle-sleeping (PreventUserIdleSystemSleep),
/// so after this long without a sound the engine pauses; the next sound starts it again before scheduling.
let AUDIO_IDLE_SECONDS = 60.0
private let IDLE_CHECK_SECONDS = 10.0

/// Plays short mono buffers through a pool of voices:
/// player → varispeed (pitch wobble) → voice mixer (volume + pan) → main mixer → small-room reverb → output.
final class SoundEngine {
    private let engine = AVAudioEngine()
    private let format = AVAudioFormat(standardFormatWithSampleRate: SAMPLE_RATE, channels: 1)!
    private let reverb = AVAudioUnitReverb()
    private var voices: [(player: AVAudioPlayerNode, speed: AVAudioUnitVarispeed, mix: AVAudioMixerNode)] = []
    private var nextVoice = 0
    private let solo = AVAudioPlayerNode() // meme sounds: own voice, so fast typing can't cut a clip short
    private var cache: [String: AVAudioPCMBuffer] = [:] // main thread only; warm() renders elsewhere and merges here
    private var lastSoundAt = ProcessInfo.processInfo.systemUptime

    /// 0…1, how much desk/room you hear around the switch.
    var room: Double = 0.25 { didSet { reverb.wetDryMix = Float(min(max(room, 0), 1)) * MAX_ROOM_WET } }

    init() {
        for _ in 0..<VOICE_POOL_SIZE {
            let player = AVAudioPlayerNode(), speed = AVAudioUnitVarispeed(), mix = AVAudioMixerNode()
            [player, speed, mix].forEach(engine.attach)
            engine.connect(player, to: speed, format: format)
            engine.connect(speed, to: mix, format: format)
            engine.connect(mix, to: engine.mainMixerNode, format: format) // pan/volume are applied at this mixer input
            voices.append((player, speed, mix))
        }
        engine.attach(solo)
        engine.connect(solo, to: engine.mainMixerNode, format: format)
        let main = engine.mainMixerNode
        engine.attach(reverb)
        engine.disconnectNodeOutput(main)
        engine.connect(main, to: reverb, format: nil)
        engine.connect(reverb, to: engine.outputNode, format: nil)
        reverb.loadFactoryPreset(.smallRoom)
        room = 0.25

        // Headphones plugged / AirPods connected: engine stops, reconnect to the new device's format and restart.
        NotificationCenter.default.addObserver(forName: .AVAudioEngineConfigurationChange, object: engine, queue: .main) { [weak self] _ in
            guard let self else { return }
            self.engine.connect(self.reverb, to: self.engine.outputNode, format: nil)
            self.start()
        }
        start()
        let idle = Timer(timeInterval: IDLE_CHECK_SECONDS, repeats: true) { [weak self] _ in self?.pauseIfIdle() }
        RunLoop.main.add(idle, forMode: .common)
    }

    private func pauseIfIdle() {
        guard engine.isRunning, ProcessInfo.processInfo.systemUptime - lastSoundAt >= AUDIO_IDLE_SECONDS else { return }
        engine.pause() // releases the device + the sleep assertion; buffers and connections stay
    }

    /// Called right before scheduling, so the first click after idle still plays.
    private func wake() {
        lastSoundAt = ProcessInfo.processInfo.systemUptime
        if !engine.isRunning { start() }
    }

    private func start() {
        requestLowLatency()
        do { try engine.start() } catch { NSLog("MechForAll: audio engine failed to start: \(error)") }
    }

    /// Smaller IO buffer = the click lands closer to the keypress. Best effort: some devices refuse.
    private func requestLowLatency() {
        guard let unit = engine.outputNode.audioUnit else { return }
        var frames = LOW_LATENCY_FRAMES
        let status = AudioUnitSetProperty(unit, kAudioDevicePropertyBufferFrameSize, kAudioUnitScope_Global, 0,
                                          &frames, UInt32(MemoryLayout<UInt32>.size))
        if status != noErr { NSLog("MechForAll: device kept its buffer size (status \(status)), latency unchanged") }
    }

    /// `key` identifies the sound; `render` only runs on a cache miss. `pan` is −1 (left) … 1 (right).
    func play(_ key: String, volume: Float, wobble: Float, pan: Float = 0, render: () -> [Float]) {
        wake()
        guard engine.isRunning, let buffer = buffer(key, render) else { return }
        let voice = voices[nextVoice]
        nextVoice = (nextVoice + 1) % voices.count
        voice.mix.volume = volume * Float.random(in: VELOCITY_JITTER)
        voice.mix.pan = min(max(pan, -1), 1)
        voice.speed.rate = wobble > 0 ? 1 + Float.random(in: -wobble...wobble) : 1
        voice.player.scheduleBuffer(buffer, at: nil, options: .interrupts)
        if !voice.player.isPlaying { voice.player.play() }
    }

    /// Longer one-shot sounds (meme deck) on a dedicated voice; a new one replaces the previous.
    func playSolo(_ key: String, volume: Float, render: () -> [Float]) {
        wake()
        guard engine.isRunning, let buffer = buffer(key, render) else { return }
        solo.volume = volume
        solo.scheduleBuffer(buffer, at: nil, options: .interrupts)
        if !solo.isPlaying { solo.play() }
    }

    /// Forget cached buffers whose key starts with `prefix` (a removed pack, a replaced moment sound).
    func forget(prefix: String) {
        cache = cache.filter { !$0.key.hasPrefix(prefix) }
    }

    /// Drop every cached buffer whose key matches (e.g. voices that are no longer selected).
    func forget(where drop: (String) -> Bool) {
        cache = cache.filter { !drop($0.key) }
    }

    /// Render sounds on a background queue and add them to the cache, so no key press pays for synthesis.
    func warm(_ items: [(key: String, render: () -> [Float])]) {
        let todo = items.filter { cache[$0.key] == nil }
        guard !todo.isEmpty else { return }
        let format = self.format
        DispatchQueue.global(qos: .utility).async { [weak self] in
            let made = todo.compactMap { item in makeBuffer(item.render(), format: format).map { (item.key, $0) } }
            DispatchQueue.main.async {
                guard let self else { return }
                for (key, buffer) in made where self.cache[key] == nil { self.cache[key] = buffer }
            }
        }
    }

    private func buffer(_ key: String, _ render: () -> [Float]) -> AVAudioPCMBuffer? {
        if let hit = cache[key] { return hit }
        guard let buf = makeBuffer(render(), format: format) else { return nil }
        cache[key] = buf
        return buf
    }
}

private func makeBuffer(_ samples: [Float], format: AVAudioFormat) -> AVAudioPCMBuffer? {
    guard !samples.isEmpty, let buf = AVAudioPCMBuffer(pcmFormat: format, frameCapacity: AVAudioFrameCount(samples.count)) else { return nil }
    buf.frameLength = buf.frameCapacity
    samples.withUnsafeBufferPointer { buf.floatChannelData![0].update(from: $0.baseAddress!, count: samples.count) }
    return buf
}
