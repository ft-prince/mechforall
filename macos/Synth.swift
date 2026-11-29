import Foundation

// Procedural keyboard sounds: no recorded samples, so no licensing baggage.
// A keystroke = a few filtered-noise bursts (click / body / plate) + a few decaying tones (case ring).

let SAMPLE_RATE = 44_100.0
let VARIANTS_PER_CLASS = 8
private let OUTPUT_PEAK: Float = 0.6 // headroom so overlapping keys don't clip
private let ATTACK_SECONDS = 0.0004
private let FADE_OUT_SECONDS = 0.004
private let MAX_SECONDS = 1.2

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

struct NoiseLayer { let freq: Double; let q: Double; let decay: Double; let level: Double; var delay = 0.0 }
struct Tone { let freq: Double; let decay: Double; let level: Double; var sweep = 1.0 }

struct Recipe {
    let id: String
    let name: String
    let layers: [NoiseLayer]
    let tones: [Tone]
    let upLevel: Double
    let upPitch: Double
    let lowpass: Double
    var pitchSpread = 0.06
    var scale: [Double]? = nil    // pitched profiles pick a note per key
    var enterBell: [Tone] = []
}

let RECIPES: [Recipe] = [
    Recipe(id: "thock", name: "Creamy Thock",
           layers: [NoiseLayer(freq: 2200, q: 0.8, decay: 0.0015, level: 0.45),
                    NoiseLayer(freq: 260, q: 2.5, decay: 0.022, level: 1.0, delay: 0.001),
                    NoiseLayer(freq: 700, q: 3, decay: 0.010, level: 0.35, delay: 0.001)],
           tones: [Tone(freq: 180, decay: 0.018, level: 0.35), Tone(freq: 420, decay: 0.012, level: 0.15)],
           upLevel: 0.35, upPitch: 1.5, lowpass: 4000),
    Recipe(id: "clack", name: "Clacky ABS",
           layers: [NoiseLayer(freq: 4200, q: 0.9, decay: 0.0012, level: 0.9),
                    NoiseLayer(freq: 1100, q: 4, decay: 0.012, level: 1.0, delay: 0.0008),
                    NoiseLayer(freq: 2300, q: 5, decay: 0.007, level: 0.4, delay: 0.0008)],
           tones: [Tone(freq: 1350, decay: 0.009, level: 0.2)],
           upLevel: 0.45, upPitch: 1.25, lowpass: 11000, pitchSpread: 0.08),
    Recipe(id: "clicky", name: "Clicky Blue",
           layers: [NoiseLayer(freq: 5200, q: 7, decay: 0.0035, level: 1.0),
                    NoiseLayer(freq: 3000, q: 1, decay: 0.001, level: 0.5),
                    NoiseLayer(freq: 800, q: 3, decay: 0.012, level: 0.8, delay: 0.016),
                    NoiseLayer(freq: 3600, q: 1, decay: 0.001, level: 0.4, delay: 0.016)],
           tones: [Tone(freq: 5800, decay: 0.004, level: 0.3)],
           upLevel: 0.55, upPitch: 1.1, lowpass: 12000, pitchSpread: 0.05),
    Recipe(id: "typewriter", name: "Typewriter",
           layers: [NoiseLayer(freq: 2600, q: 1.2, decay: 0.003, level: 1.0),
                    NoiseLayer(freq: 350, q: 2, decay: 0.035, level: 0.8, delay: 0.002),
                    NoiseLayer(freq: 1200, q: 2, decay: 0.015, level: 0.4, delay: 0.004)],
           tones: [Tone(freq: 1870, decay: 0.05, level: 0.22), Tone(freq: 2930, decay: 0.04, level: 0.15),
                   Tone(freq: 4470, decay: 0.03, level: 0.08)],
           upLevel: 0.3, upPitch: 1.3, lowpass: 9000, pitchSpread: 0.07,
           enterBell: [Tone(freq: 2093, decay: 0.45, level: 1.0), Tone(freq: 4186, decay: 0.25, level: 0.3),
                       Tone(freq: 6279, decay: 0.15, level: 0.1)]),
    Recipe(id: "bubble", name: "Bubble Pop",
           layers: [NoiseLayer(freq: 3000, q: 1, decay: 0.0008, level: 0.25)],
           tones: [Tone(freq: 520, decay: 0.045, level: 1.0, sweep: 1.8)],
           upLevel: 0.25, upPitch: 1.5, lowpass: 8000,
           scale: [1, 9.0 / 8, 5.0 / 4, 3.0 / 2, 5.0 / 3, 2, 9.0 / 4, 5.0 / 2]), // major pentatonic
]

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
        let freq = tone.freq * pitch * (1 + (tone.sweep - 1) * min(t / 0.03, 1))
        phase += 2 * Double.pi * freq / SAMPLE_RATE
        return sin(phase) * envelope(t, decay: decay) * tone.level
    }
}

private func lowpassed(_ s: [Double], cutoff: Double) -> [Double] {
    let a = 1 - exp(-2 * Double.pi * cutoff / SAMPLE_RATE)
    var y = 0.0
    return s.map { y += a * ($0 - y); return y }
}

// MARK: - Keystroke

private let CLASS_PITCH: [KeyClass: Double] = [.normal: 1, .big: 0.85, .space: 0.7, .enter: 0.85]
private let CLASS_DECAY: [KeyClass: Double] = [.normal: 1, .big: 1.3, .space: 1.6, .enter: 1.3]
private let CLASS_RATTLE: [KeyClass: Double] = [.big: 0.009, .space: 0.014, .enter: 0.009] // stabilizer rattle delay

func synthesize(_ r: Recipe, keyClass cls: KeyClass, isDown: Bool, variant v: Int) -> [Float] {
    let spread = Double(v) / Double(VARIANTS_PER_CLASS - 1) * 2 - 1
    let basePitch = r.scale.map { $0[v % $0.count] } ?? (1 + r.pitchSpread * spread)
    let pitch = basePitch * CLASS_PITCH[cls]! * (isDown ? 1 : r.upPitch)
    let decayScale = CLASS_DECAY[cls]! * (isDown ? 1 : 0.6)

    var layers = r.layers
    if let rattle = CLASS_RATTLE[cls], let first = layers.first {
        layers.append(NoiseLayer(freq: first.freq, q: first.q, decay: first.decay, level: first.level * 0.35, delay: rattle))
    }
    let bell = (isDown && cls == .enter) ? r.enterBell : []
    let longest = (layers.map { $0.delay + $0.decay * decayScale } + (r.tones + bell).map { $0.decay * decayScale }).max() ?? 0.05
    let count = Int(min(longest * 7 + 0.01, MAX_SECONDS) * SAMPLE_RATE)

    var rng = Rng(state: UInt64(v + 1) &* 0x9E37_79B9_7F4A_7C15 ^ UInt64(KeyClass.allCases.firstIndex(of: cls)!) | 1)
    var mix = [Double](repeating: 0, count: count)
    for l in layers { for (i, x) in renderNoise(l, pitch: pitch, decayScale: decayScale, count: count, rng: &rng).enumerated() { mix[i] += x } }
    for t in r.tones { for (i, x) in renderTone(t, pitch: pitch, decayScale: decayScale, count: count).enumerated() { mix[i] += x } }
    for t in bell { for (i, x) in renderTone(t, pitch: 1, decayScale: 1, count: count).enumerated() { mix[i] += x } } // bell stays in tune

    let fadeStart = count - Int(FADE_OUT_SECONDS * SAMPLE_RATE)
    let shaped = lowpassed(mix, cutoff: r.lowpass).enumerated().map { i, x in
        i < fadeStart ? x : x * Double(count - i) / Double(count - fadeStart)
    }
    let level = Double(OUTPUT_PEAK) * (isDown ? 1 : r.upLevel)
    return normalized(shaped, to: level).map(Float.init)
}

/// `MechForAll --selftest`: every sound renders, is audible, finite and never clips.
func runSelfTest() -> Never {
    for r in RECIPES { for cls in KeyClass.allCases { for down in [true, false] { for v in 0..<VARIANTS_PER_CLASS {
        let s = synthesize(r, keyClass: cls, isDown: down, variant: v)
        let peak = s.map(abs).max() ?? 0
        precondition(!s.isEmpty && s.allSatisfy(\.isFinite), "\(r.id)/\(cls)/\(down)/\(v) not finite")
        precondition(peak <= OUTPUT_PEAK + 1e-4 && peak > 0.05, "\(r.id)/\(cls)/\(down)/\(v) peak \(peak)")
    } } } }
    precondition((0...127).allSatisfy { variant(for: $0) == variant(for: $0) && (0..<VARIANTS_PER_CLASS).contains(variant(for: $0)) })
    precondition(Set((0...50).map(variant(for:))).count > 4, "key voices should vary")
    precondition(keyClass(for: 49) == .space && keyClass(for: 36) == .enter && keyClass(for: 0) == .normal)
    print("selftest ok: \(RECIPES.count) profiles")
    exit(0)
}
