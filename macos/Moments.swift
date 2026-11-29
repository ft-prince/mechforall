import Foundation

// Moments: a shortcut (⌘C, ⌘S…) that also plays a sound and pops a meme card on the deck.
// The shortcut itself is never swallowed: copy still copies.

let MOMENT_THROTTLE_SECONDS = 0.4
let MAX_CAPTION_LENGTH = 60
let MOMENT_SOUND_SECONDS = 6.0 // memes run longer than a keystroke
let MOMENT_IMAGE_EXTENSIONS: Set<String> = ["png", "jpg", "jpeg", "gif", "heic", "webp", "tiff"]
private let MODIFIER_NAMES: Set<String> = ["cmd", "opt", "ctrl", "shift"]
private let MAX_ID_LENGTH = 64

struct Moment: Codable, Equatable {
    var id: String
    var keyCode: Int
    var modifiers: [String]  // sorted subset of cmd / opt / ctrl / shift
    var caption: String
    var soundPath: String?
    var imagePath: String?
    var enabled = true
}

let DEFAULT_MOMENTS = [
    Moment(id: "default-copy", keyCode: 8, modifiers: ["cmd"], caption: "copied!"),
    Moment(id: "default-paste", keyCode: 9, modifiers: ["cmd"], caption: "pasted!"),
    Moment(id: "default-undo", keyCode: 6, modifiers: ["cmd"], caption: "oops, undo"),
    Moment(id: "default-save", keyCode: 1, modifiers: ["cmd"], caption: "saved ✦"),
]

enum MomentFiles {
    static let root = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("MechForAll/moments", isDirectory: true)

    /// Picked files live directly inside our moments folder, nowhere else.
    static func contains(_ path: String) -> Bool {
        let url = URL(fileURLWithPath: path).standardizedFileURL.resolvingSymlinksInPath()
        return url.deletingLastPathComponent().path == root.standardizedFileURL.resolvingSymlinksInPath().path
            && FileManager.default.fileExists(atPath: url.path)
    }
}

func isValidMomentId(_ id: String) -> Bool {
    !id.isEmpty && id.count <= MAX_ID_LENGTH && id.unicodeScalars.allSatisfy { ("a"..."z").contains($0) || ("0"..."9").contains($0) || $0 == "-" }
}

/// JS boundary. Paths: key absent → keep the existing file, "" (or null) → clear, string → must be one of our files.
func validMoment(_ raw: [String: Any], existing: [Moment], fileOK: (String) -> Bool = MomentFiles.contains) -> Moment? {
    guard let code = raw["keyCode"] as? Int, (0...127).contains(code) else { return nil }
    let mods = raw["modifiers"] as? [String] ?? []
    guard mods.allSatisfy(MODIFIER_NAMES.contains) else { return nil }
    let caption = (raw["caption"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    guard !caption.isEmpty, caption.count <= MAX_CAPTION_LENGTH else { return nil }
    let id = raw["id"] as? String ?? "m-" + UUID().uuidString.lowercased()
    guard isValidMomentId(id) else { return nil }
    let old = existing.first { $0.id == id }

    func path(_ key: String, current: String?) -> String?? { // .none = invalid
        guard let value = raw[key] else { return .some(current) }
        guard let p = value as? String, !p.isEmpty else { return .some(nil) }
        return fileOK(p) ? .some(p) : .none
    }
    guard let sound = path("soundPath", current: old?.soundPath), let image = path("imagePath", current: old?.imagePath) else { return nil }
    return Moment(id: id, keyCode: code, modifiers: Array(Set(mods)).sorted(), caption: caption,
                  soundPath: sound, imagePath: image, enabled: raw["enabled"] as? Bool ?? old?.enabled ?? true)
}

/// Exact modifier match: ⌘⇧C is not ⌘C.
func momentsMatching(_ list: [Moment], keyCode: Int, modifiers: [String]) -> [Moment] {
    let mods = modifiers.sorted()
    return list.filter { $0.enabled && $0.keyCode == keyCode && $0.modifiers.sorted() == mods }
}

/// One card per moment per 400 ms, so holding ⌘V doesn't bury you in cards.
struct MomentThrottle {
    private var last: [String: Double] = [:]
    mutating func allow(_ id: String, now: Double) -> Bool {
        if let t = last[id], now - t < MOMENT_THROTTLE_SECONDS { return false }
        last[id] = now
        return true
    }
}

func runMomentSelfTest() {
    let ok: (String) -> Bool = { $0.hasPrefix("/ok/") }
    let base = Moment(id: "m-1", keyCode: 8, modifiers: ["cmd"], caption: "copied!", soundPath: "/ok/a.wav", imagePath: "/ok/b.gif")
    let keep = validMoment(["id": "m-1", "keyCode": 8, "modifiers": ["cmd"], "caption": " yo ", "enabled": false], existing: [base], fileOK: ok)
    precondition(keep?.soundPath == "/ok/a.wav" && keep?.imagePath == "/ok/b.gif" && keep?.caption == "yo" && keep?.enabled == false, "absent keeps files")
    let cleared = validMoment(["id": "m-1", "keyCode": 8, "caption": "x", "soundPath": "", "imagePath": NSNull()], existing: [base], fileOK: ok)
    precondition(cleared != nil && cleared?.soundPath == nil && cleared?.imagePath == nil, "empty clears")
    precondition(validMoment(["keyCode": 8, "caption": "x", "imagePath": "/etc/passwd"], existing: [], fileOK: ok) == nil, "foreign path")
    precondition(validMoment(["keyCode": 8, "caption": String(repeating: "a", count: 61)], existing: [], fileOK: ok) == nil, "caption cap")
    precondition(validMoment(["keyCode": 300, "caption": "x"], existing: [], fileOK: ok) == nil, "key range")
    precondition(validMoment(["keyCode": 8, "caption": "x", "modifiers": ["hyper"]], existing: [], fileOK: ok) == nil, "bad modifier")
    precondition(validMoment(["id": "../x", "keyCode": 8, "caption": "x"], existing: [], fileOK: ok) == nil, "bad id")
    precondition(validMoment(["keyCode": 8, "caption": "x", "modifiers": ["shift", "cmd", "cmd"]], existing: [], fileOK: ok)?.modifiers == ["cmd", "shift"], "mods normalised")
    precondition(momentsMatching(DEFAULT_MOMENTS, keyCode: 8, modifiers: ["cmd"]).map(\.id) == ["default-copy"], "⌘C matches")
    precondition(momentsMatching(DEFAULT_MOMENTS, keyCode: 8, modifiers: ["cmd", "shift"]).isEmpty && momentsMatching(DEFAULT_MOMENTS, keyCode: 8, modifiers: []).isEmpty, "exact modifiers")
    var t = MomentThrottle()
    precondition(t.allow("a", now: 0) && !t.allow("a", now: 0.2) && t.allow("b", now: 0.2) && t.allow("a", now: 0.5), "throttle")
}
