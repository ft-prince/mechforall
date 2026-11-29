import AVFoundation

// Custom sound packs: a folder of recordings (or a Mechvibes pack) copied into
// ~/Library/Application Support/MechForAll/packs/<slug>/ with a pack.json describing which file plays when.

let PACK_AUDIO_EXTENSIONS: Set<String> = ["wav", "mp3", "m4a", "aif", "aiff", "caf", "flac"]
let CUSTOM_PREFIX = "custom."
private let SILENCE: Float = 0.003_16             // −50 dB
private let PRE_ROLL_SECONDS = 0.002               // keep the very start of the attack
let MAX_SOUND_SECONDS = 1.5
private let FADE_SECONDS = 0.004
private let MAX_SOURCE_SECONDS = 300.0             // a sprite sheet, not an album
let MAX_FILES_IN_PACK = 400
let MAX_BYTES_PER_FILE = 20 * 1024 * 1024
private let MAX_NAME_LENGTH = 40
/// Mechvibes speaks libuiohook scan codes; these are the keys that sound different on a real board.
private let UIOHOOK_TO_MAC: [String: Int] = ["57": 49, "28": 36, "14": 51, "42": 56, "54": 60, "15": 48, "58": 57]

struct PackSlice: Codable, Hashable {
    var file: String
    var start: Double? = nil    // seconds, Mechvibes sprite sheets only
    var duration: Double? = nil
}

struct PackManifest: Codable, Equatable {
    var name: String
    var device: String                       // keyboard | mouse
    var press: [PackSlice] = []
    var release: [PackSlice] = []
    var keyed: [String: PackSlice] = [:]     // macOS key code → slice (space, return, delete, shifts…)
    var mouse: [String: [PackSlice]] = [:]   // left | right | middle | scroll
    var isEmpty: Bool { press.isEmpty && release.isEmpty && keyed.isEmpty && mouse.values.allSatisfy(\.isEmpty) }
    var files: Set<String> { Set((press + release + Array(keyed.values) + mouse.values.flatMap { $0 }).map(\.file)) }
}

enum PackError: LocalizedError {
    case ogg, noAudio, tooBig, missing(String), undecodable(String), badConfig
    var errorDescription: String? {
        switch self {
        case .ogg: return "Ogg files don't play on macOS yet. Convert them to .wav first (e.g. in Audacity), then import again."
        case .noAudio: return "No sounds found. Pick .wav, .mp3, .m4a, .aif, .caf or .flac files, or a folder of them."
        case .tooBig: return "That's a lot! Keep it under \(MAX_FILES_IN_PACK) files of 20 MB each."
        case let .missing(f): return "config.json mentions “\(f)”, but it isn't in the folder."
        case let .undecodable(f): return "Couldn't read “\(f)”. Is it a real audio file?"
        case .badConfig: return "config.json doesn't look like a Mechvibes pack."
        }
    }
}

// MARK: - Pure mapping (selftested)

/// Plain files: the name says what it is (space.wav, enter.wav, key-up-3.wav, left.wav, scroll.wav…).
func manifestFromFiles(name: String, device: String, files: [String]) -> PackManifest {
    var m = PackManifest(name: name, device: device)
    for file in files.sorted() {
        let base = (file as NSString).deletingPathExtension.lowercased()
        let words = Set(base.split { !$0.isLetter && !$0.isNumber }.map(String.init))
        let has = { (w: String) in w.count >= 4 ? base.contains(w) : words.contains(w) } // "up" must be a word, not "pop"
        let slice = PackSlice(file: file)
        if has("up") || has("release") { m.release.append(slice); continue }
        if device == "mouse" {
            let role = ["left", "right", "middle", "scroll"].first(where: has) ?? (has("wheel") ? "scroll" : nil)
            if let role { m.mouse[role, default: []].append(slice) } else { m.press.append(slice) }
        } else if has("backspace") || has("delete") { m.keyed["51"] = slice // before "space": backSPACE
        } else if has("space") { m.keyed["49"] = slice
        } else if has("enter") || has("return") { m.keyed["36"] = slice
        } else { m.press.append(slice) }
    }
    return m
}

/// Mechvibes config.json: "single" = one sprite file + [startMs, durationMs] per key, "multi" = a file per key.
func manifestFromMechvibes(_ json: [String: Any], device: String, fallbackName: String) -> PackManifest? {
    guard let defines = json["defines"] as? [String: Any], !defines.isEmpty else { return nil }
    let name = (json["name"] as? String).map(cleanName) ?? fallbackName
    var m = PackManifest(name: name.isEmpty ? fallbackName : name, device: device)
    let sprite = json["sound"] as? String
    let isSingle = (json["key_define_type"] as? String ?? "single") == "single"
    for code in defines.keys.sorted(by: { (Int($0) ?? 0) < (Int($1) ?? 0) }) {
        let slice: PackSlice
        if isSingle {
            let t = (defines[code] as? [Any])?.compactMap { ($0 as? NSNumber)?.doubleValue } ?? []
            guard let sprite, t.count >= 2, t[0] >= 0, t[1] > 0 else { continue }
            slice = PackSlice(file: sprite, start: t[0] / 1000, duration: t[1] / 1000)
        } else {
            guard let file = defines[code] as? String, !file.isEmpty else { continue }
            slice = PackSlice(file: (file as NSString).lastPathComponent)
        }
        if let mac = UIOHOOK_TO_MAC[code] { m.keyed[String(mac)] = slice }
        m.press.append(slice) // every define joins the pool the other keys hash into
    }
    return m.isEmpty ? nil : m
}

private func pick(_ list: [PackSlice], _ seed: Int) -> PackSlice? {
    list.isEmpty ? nil : list[Int((UInt32(truncatingIfNeeded: seed) &* 2_654_435_761) >> 7) % list.count]
}

func packSlice(_ m: PackManifest, keyCode: Int, isDown: Bool) -> PackSlice? {
    guard isDown else { return pick(m.release, keyCode) }
    if let s = m.keyed[String(keyCode)] ?? (keyCode == 76 ? m.keyed["36"] : nil) { return s } // keypad enter = return
    return pick(m.press.isEmpty ? m.keyed.keys.sorted().compactMap { m.keyed[$0] } : m.press, keyCode)
}

func packSlice(_ m: PackManifest, mouse sound: MouseSound, variant v: Int) -> PackSlice? {
    switch sound {
    case let .click(button, isDown):
        guard isDown else { return pick(m.release, v) }
        let role = button == .back || button == .forward ? "middle" : button.rawValue
        return pick(m.mouse[role] ?? [], v) ?? pick(m.mouse["left"] ?? [], v) ?? pick(m.press, v)
    case .scroll:
        return pick(m.mouse["scroll"] ?? [], v)
    }
}

/// Trim leading silence, cap length, soft tail, match the built-in voices' loudness.
func conditioned(_ s: [Float], maxSeconds: Double = MAX_SOUND_SECONDS) -> [Float] {
    guard let first = s.firstIndex(where: { abs($0) > SILENCE }) else { return [] }
    let start = max(first - Int(PRE_ROLL_SECONDS * SAMPLE_RATE), 0)
    var out = Array(s[start..<min(s.count, start + Int(maxSeconds * SAMPLE_RATE))])
    let fade = min(Int(FADE_SECONDS * SAMPLE_RATE), out.count)
    for i in 0..<fade { out[out.count - 1 - i] *= Float(i) / Float(fade) }
    let peak = out.map(abs).max() ?? 0
    return peak > 0 ? out.map { $0 / peak * OUTPUT_PEAK } : out
}

func cleanName(_ s: String) -> String { String(s.trimmingCharacters(in: .whitespacesAndNewlines).prefix(MAX_NAME_LENGTH)) }

func slugify(_ s: String) -> String {
    let mapped = String(s.lowercased().map { ($0.isLetter || $0.isNumber) && $0.isASCII ? $0 : "-" })
    let slug = mapped.split(separator: "-").joined(separator: "-")
    return slug.isEmpty ? "pack" : String(slug.prefix(MAX_NAME_LENGTH))
}

func isValidSlug(_ s: String) -> Bool {
    !s.isEmpty && s.count <= MAX_NAME_LENGTH + 4 && s.unicodeScalars.allSatisfy { ("a"..."z").contains($0) || ("0"..."9").contains($0) || $0 == "-" }
}

/// A file name from pack.json may only point inside its own pack folder.
func isSafeFileName(_ f: String) -> Bool { !f.isEmpty && !f.contains("/") && !f.hasPrefix(".") && f.count <= 255 }

// MARK: - Decoding

/// Any CoreAudio-readable file → 44.1 kHz mono float.
func decodeAudio(_ url: URL) -> [Float]? {
    do {
        let file = try AVAudioFile(forReading: url)
        let inFormat = file.processingFormat
        guard Double(file.length) / inFormat.sampleRate <= MAX_SOURCE_SECONDS,
              let input = AVAudioPCMBuffer(pcmFormat: inFormat, frameCapacity: AVAudioFrameCount(file.length)) else { return nil }
        try file.read(into: input)
        let outFormat = AVAudioFormat(standardFormatWithSampleRate: SAMPLE_RATE, channels: 1)!
        guard let converter = AVAudioConverter(from: inFormat, to: outFormat),
              let output = AVAudioPCMBuffer(pcmFormat: outFormat, frameCapacity: AVAudioFrameCount(Double(input.frameLength) * SAMPLE_RATE / inFormat.sampleRate) + 4096)
        else { return nil }
        converter.downmix = true
        var fed = false, error: NSError?
        let status = converter.convert(to: output, error: &error) { _, outStatus in
            if fed { outStatus.pointee = .endOfStream; return nil }
            fed = true
            outStatus.pointee = .haveData
            return input
        }
        guard status != .error, let data = output.floatChannelData else {
            NSLog("MechForAll: couldn't convert \(url.lastPathComponent): \(error?.localizedDescription ?? "unknown")")
            return nil
        }
        return Array(UnsafeBufferPointer(start: data[0], count: Int(output.frameLength)))
    } catch {
        NSLog("MechForAll: couldn't read \(url.lastPathComponent): \(error)")
        return nil
    }
}

func runPackSelfTest() {
    let plain = manifestFromFiles(name: "t", device: "keyboard", files: ["a.wav", "b.wav", "space.wav", "Enter.wav", "key-up.wav", "pop.wav", "backspace.mp3"])
    precondition(plain.keyed["49"]?.file == "space.wav" && plain.keyed["36"]?.file == "Enter.wav" && plain.keyed["51"] != nil, "named keys")
    precondition(plain.release.map(\.file) == ["key-up.wav"] && plain.press.map(\.file) == ["a.wav", "b.wav", "pop.wav"], "pop is not 'up'")
    precondition(packSlice(plain, keyCode: 49, isDown: true)?.file == "space.wav" && packSlice(plain, keyCode: 0, isDown: false)?.file == "key-up.wav", "lookup")
    precondition(packSlice(plain, keyCode: 7, isDown: true) == packSlice(plain, keyCode: 7, isDown: true), "a key keeps its voice")
    let mouse = manifestFromFiles(name: "m", device: "mouse", files: ["left.wav", "right_click.wav", "wheel.wav", "release.wav"])
    precondition(packSlice(mouse, mouse: .click(.right, isDown: true), variant: 0)?.file == "right_click.wav", "mouse right")
    precondition(packSlice(mouse, mouse: .click(.back, isDown: true), variant: 0)?.file == "left.wav", "side falls back to left")
    precondition(packSlice(mouse, mouse: .scroll, variant: 1)?.file == "wheel.wav" && packSlice(mouse, mouse: .click(.left, isDown: false), variant: 0)?.file == "release.wav", "scroll + release")
    let mv = manifestFromMechvibes(["name": "MX", "key_define_type": "single", "sound": "s.wav",
                                    "defines": ["57": [100, 80], "30": [0, 90], "31": NSNull(), "28": [200, 0]]], device: "keyboard", fallbackName: "x")
    precondition(mv?.keyed["49"]?.start == 0.1 && mv?.press.count == 2 && mv?.keyed["36"] == nil, "mechvibes sprite + nulls + zero length")
    let multi = manifestFromMechvibes(["key_define_type": "multi", "defines": ["14": "sub/bs.wav", "2": "a.wav"]], device: "keyboard", fallbackName: "fb")
    precondition(multi?.name == "fb" && multi?.keyed["51"]?.file == "bs.wav", "mechvibes multi strips folders")
    precondition(manifestFromMechvibes(["defines": [:] as [String: Any]], device: "keyboard", fallbackName: "x") == nil, "empty config")
    let sound = [Float](repeating: 0, count: 1000) + (0..<100_000).map { Float(sin(Double($0) / 9)) * 0.2 }
    let c = conditioned(sound)
    precondition(c.count <= Int(MAX_SOUND_SECONDS * SAMPLE_RATE) && abs((c.map(abs).max() ?? 0) - OUTPUT_PEAK) < 0.01 && c.last == 0, "trim/cap/normalize/fade")
    precondition(conditioned([Float](repeating: 0.0001, count: 50)).isEmpty, "silence is nothing")
    precondition(slugify("Cherry MX Black / ABS!") == "cherry-mx-black-abs" && isValidSlug("cherry-mx") && !isValidSlug("../x"), "slugs")
    precondition(!isSafeFileName("../evil.wav") && !isSafeFileName(".hidden") && isSafeFileName("a b.wav"), "file names")
}
