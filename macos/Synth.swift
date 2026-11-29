import Foundation

// Procedural keyboard + mouse sounds: no recorded samples, so no licensing baggage.
// A sound = a few filtered-noise bursts (click / body / plate) + a few decaying tones (case ring).
// The recipes themselves live in Recipes.swift.

let SAMPLE_RATE = 44_100.0
let VARIANTS_PER_CLASS = 8
let MOUSE_VARIANTS = 3
let OUTPUT_PEAK: Float = 0.6 // headroom so overlapping keys don't clip
private let ATTACK_SECONDS = 0.0004
private let FADE_OUT_SECONDS = 0.004
private let MAX_SECONDS = 1.2
private let SWEEP_SECONDS = 0.03

enum Wave { case sine, square, triangle }
struct NoiseLayer { let freq: Double; let q: Double; let decay: Double; let level: Double; var delay = 0.0 }
struct Tone { let freq: Double; let decay: Double; let level: Double; var sweep = 1.0; var wave = Wave.sine }

struct Recipe {
    let id: String
    let name: String
    var family = ""                // keyboard only: thocky | clacky | clicky | silly
    let layers: [NoiseLayer]
    let tones: [Tone]
    let upLevel: Double
    let upPitch: Double
    let lowpass: Double
    var pitchSpread = 0.06
    var scale: [Double]? = nil     // pitched profiles pick a note per key
    var enterBell: [Tone] = []
    var upLayersOnly = false       // release = just the noise (no second musical note)
}

// MARK: - Keyboard

enum KeyClass: String, CaseIterable { case normal, big, space, enter }

func keyClass(for keyCode: Int) -> KeyClass {
    switch keyCode {
    case 49: return .space
    case 36, 76: return .enter
    case 51, 117, 48, 56, 60, 57: return .big // delete, fwd-delete, tab, shifts, caps
    default: return .normal
    }
}

/// Each physical key keeps the same "voice", like a real board, but neighbours differ.
func variant(for keyCode: Int) -> Int {
    Int((UInt32(truncatingIfNeeded: keyCode) &* 2_654_435_761) >> 16) % VARIANTS_PER_CLASS
}

private let CLASS_PITCH: [KeyClass: Double] = [.normal: 1, .big: 0.85, .space: 0.7, .enter: 0.85]
private let CLASS_DECAY: [KeyClass: Double] = [.normal: 1, .big: 1.3, .space: 1.6, .enter: 1.3]
private let CLASS_RATTLE: [KeyClass: Double] = [.big: 0.009, .space: 0.014, .enter: 0.009] // stabilizer rattle delay

func synthesize(_ r: Recipe, keyClass cls: KeyClass, isDown: Bool, variant v: Int) -> [Float] {
    let spread = Double(v) / Double(VARIANTS_PER_CLASS - 1) * 2 - 1
    let basePitch = r.scale.map { $0[v % $0.count] } ?? (1 + r.pitchSpread * spread)
    let classIndex = UInt64(KeyClass.allCases.firstIndex(of: cls)!)
    return render(r, pitch: basePitch * CLASS_PITCH[cls]! * (isDown ? 1 : r.upPitch),
                  decayScale: CLASS_DECAY[cls]! * (isDown ? 1 : 0.6),
                  level: isDown ? 1 : r.upLevel,
                  rattle: CLASS_RATTLE[cls],
                  bell: (isDown && cls == .enter) ? r.enterBell : [],
                  withTones: isDown || !r.upLayersOnly,
                  seed: UInt64(v + 1) &* 0x9E37_79B9_7F4A_7C15 ^ classIndex)
}

// MARK: - Mouse

enum MouseButton: String, CaseIterable { case left, right, middle, back, forward }
enum MouseSound { case click(MouseButton, isDown: Bool), scroll }

private let BUTTON_PITCH: [MouseButton: Double] = [.left: 1, .right: 0.9, .middle: 0.8, .back: 0.85, .forward: 0.85] // side buttons sound like the middle
private let SCROLL_PITCH = 1.5, SCROLL_DECAY = 0.35, SCROLL_LEVEL = 0.35

func synthesize(_ r: Recipe, mouse sound: MouseSound, variant v: Int) -> [Float] {
    let jitter = 1 + 0.02 * Double(v - MOUSE_VARIANTS / 2)
    let seed = UInt64(v + 101) &* 0xBF58_476D_1CE4_E5B9
    switch sound {
    case let .click(button, isDown):
        return render(r, pitch: jitter * BUTTON_PITCH[button]! * (isDown ? 1 : r.upPitch), decayScale: isDown ? 1 : 0.6,
                      level: isDown ? 1 : r.upLevel, rattle: nil, bell: [], withTones: true, seed: seed)
    case .scroll:
        return render(r, pitch: jitter * SCROLL_PITCH, decayScale: SCROLL_DECAY, level: SCROLL_LEVEL,
                      rattle: nil, bell: [], withTones: true, seed: seed)
    }
}

// MARK: - DSP building blocks

private struct Rng {
    var state: UInt64
    mutating func noise() -> Double { // xorshift64, [-1, 1)
        state ^= state << 13; state ^= state >> 7; state ^= state << 17
        return Double(state >> 11) / Double(1 << 53) * 2 - 1
    }
}

private struct Bandpass { // RBJ cookbook, 0 dB peak gain
    let b0, b2, a1, a2: Double
    var x1 = 0.0, x2 = 0.0, y1 = 0.0, y2 = 0.0
    init(freq: Double, q: Double) {
        let w = 2 * Double.pi * min(freq, SAMPLE_RATE * 0.45) / SAMPLE_RATE
        let alpha = sin(w) / (2 * q), a0 = 1 + alpha
        b0 = alpha / a0; b2 = -alpha / a0; a1 = -2 * cos(w) / a0; a2 = (1 - alpha) / a0
    }
    mutating func run(_ x: Double) -> Double {
        let y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2
        x2 = x1; x1 = x; y2 = y1; y1 = y
        return y
    }
}

private func envelope(_ t: Double, decay: Double) -> Double {
    guard t >= 0 else { return 0 }
    return min(t / ATTACK_SECONDS, 1) * exp(-t / decay)
}

private func normalized(_ s: [Double], to peak: Double) -> [Double] {
    let maxAbs = s.map(abs).max() ?? 0
    return maxAbs > 0 ? s.map { $0 / maxAbs * peak } : s
}

private func oscillator(_ phase: Double, _ wave: Wave) -> Double {
    switch wave {
    case .sine: return sin(phase)
    case .square: return sin(phase) >= 0 ? 1 : -1
    case .triangle: return 2 / Double.pi * asin(sin(phase))
    }
}

private func renderNoise(_ l: NoiseLayer, pitch: Double, decayScale: Double, count: Int, rng: inout Rng) -> [Double] {
    var filter = Bandpass(freq: l.freq * pitch, q: l.q)
    let decay = l.decay * decayScale
    let raw = (0..<count).map { i in filter.run(rng.noise() * envelope(Double(i) / SAMPLE_RATE - l.delay, decay: decay)) }
    return normalized(raw, to: l.level) // per-layer peak so `level` means the same at any Q
}

private func renderTone(_ tone: Tone, pitch: Double, decayScale: Double, count: Int) -> [Double] {
    var phase = 0.0
    let decay = tone.decay * decayScale
    return (0..<count).map { i in
        let t = Double(i) / SAMPLE_RATE
        let freq = tone.freq * pitch * (1 + (tone.sweep - 1) * min(t / SWEEP_SECONDS, 1))
        phase += 2 * Double.pi * freq / SAMPLE_RATE
        return oscillator(phase, tone.wave) * envelope(t, decay: decay) * tone.level
    }
}

private func lowpassed(_ s: [Double], cutoff: Double) -> [Double] {
    let a = 1 - exp(-2 * Double.pi * cutoff / SAMPLE_RATE)
    var y = 0.0
    return s.map { y += a * ($0 - y); return y }
}

private func render(_ r: Recipe, pitch: Double, decayScale: Double, level: Double, rattle: Double?,
                    bell: [Tone], withTones: Bool, seed: UInt64) -> [Float] {
    var layers = r.layers
    if let rattle, let first = layers.first {
        layers.append(NoiseLayer(freq: first.freq, q: first.q, decay: first.decay, level: first.level * 0.35, delay: rattle))
    }
    let tones = withTones ? r.tones : []
    let longest = (layers.map { $0.delay + $0.decay * decayScale } + tones.map { $0.decay * decayScale } + bell.map(\.decay)).max() ?? 0.05
    let count = Int(min(longest * 7 + 0.01, MAX_SECONDS) * SAMPLE_RATE)

    var rng = Rng(state: seed | 1)
    var mix = [Double](repeating: 0, count: count)
    for l in layers { for (i, x) in renderNoise(l, pitch: pitch, decayScale: decayScale, count: count, rng: &rng).enumerated() { mix[i] += x } }
    for t in tones { for (i, x) in renderTone(t, pitch: pitch, decayScale: decayScale, count: count).enumerated() { mix[i] += x } }
    for t in bell { for (i, x) in renderTone(t, pitch: 1, decayScale: 1, count: count).enumerated() { mix[i] += x } } // bell stays in tune

    let fadeStart = count - Int(FADE_OUT_SECONDS * SAMPLE_RATE)
    let shaped = lowpassed(mix, cutoff: r.lowpass).enumerated().map { i, x in
        i < fadeStart ? x : x * Double(count - i) / Double(count - fadeStart)
    }
    return normalized(shaped, to: Double(OUTPUT_PEAK) * level).map(Float.init)
}

// MARK: - Moments jingle

private let JINGLE_NOTES: [(at: Double, freq: Double, decay: Double)] = [(0, 1046.5, 0.09), (0.07, 1318.5, 0.09), (0.14, 1568, 0.1), (0.21, 2093, 0.32)]
private let JINGLE_SECONDS = 0.75

/// A tiny "ta-da!" for moments without their own sound: C–E–G–C arpeggio, triangle wave + sparkle octave.
func synthesizeJingle() -> [Float] {
    let count = Int(JINGLE_SECONDS * SAMPLE_RATE)
    var mix = [Double](repeating: 0, count: count)
    for note in JINGLE_NOTES {
        let offset = Int(note.at * SAMPLE_RATE)
        let body = renderTone(Tone(freq: note.freq, decay: note.decay, level: 1, wave: .triangle), pitch: 1, decayScale: 1, count: count - offset)
        let sparkle = renderTone(Tone(freq: note.freq * 2, decay: note.decay * 0.5, level: 0.25), pitch: 1, decayScale: 1, count: count - offset)
        for i in 0..<(count - offset) { mix[offset + i] += body[i] + sparkle[i] }
    }
    return normalized(mix, to: Double(OUTPUT_PEAK) * 0.9).map(Float.init)
}

// MARK: - Self-test

private func check(_ s: [Float], _ label: String) {
    let peak = s.map(abs).max() ?? 0
    precondition(!s.isEmpty && s.allSatisfy(\.isFinite), "\(label) not finite")
    precondition(peak <= OUTPUT_PEAK + 1e-4 && peak > 0.05, "\(label) peak \(peak)")
}

/// `MechForAll --selftest`: every sound renders, is audible, finite and never clips.
func runSelfTest() -> Never {
    for r in RECIPES { for cls in KeyClass.allCases { for down in [true, false] { for v in 0..<VARIANTS_PER_CLASS {
        check(synthesize(r, keyClass: cls, isDown: down, variant: v), "\(r.id)/\(cls)/\(down)/\(v)")
    } } } }
    for r in MOUSE_RECIPES { for v in 0..<MOUSE_VARIANTS {
        check(synthesize(r, mouse: .scroll, variant: v), "mouse \(r.id)/scroll/\(v)")
        for b in MouseButton.allCases { for down in [true, false] {
            check(synthesize(r, mouse: .click(b, isDown: down), variant: v), "mouse \(r.id)/\(b)/\(down)/\(v)")
        } }
    } }
    precondition(Set(RECIPES.map(\.id)).count == RECIPES.count, "keyboard ids must be unique")
    precondition(Set(MOUSE_RECIPES.map(\.id)).count == MOUSE_RECIPES.count, "mouse ids must be unique")
    precondition(RECIPES.allSatisfy { ["thocky", "clacky", "clicky", "silly"].contains($0.family) }, "unknown family")
    precondition((0...127).allSatisfy { (0..<VARIANTS_PER_CLASS).contains(variant(for: $0)) })
    precondition(Set((0...50).map(variant(for:))).count > 4, "key voices should vary")
    precondition(keyClass(for: 49) == .space && keyClass(for: 36) == .enter && keyClass(for: 0) == .normal)
    check(synthesizeJingle(), "moment jingle")
    runGestureSelfTest()
    runTrickValidationSelfTest()
    runRealismSelfTest()
    runPackSelfTest()
    runMomentSelfTest()
    runDeckSelfTest()
    print("selftest ok: \(RECIPES.count) keyboard + \(MOUSE_RECIPES.count) mouse profiles, gestures, packs, moments, deck, stereo")
    exit(0)
}
