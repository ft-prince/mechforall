import Foundation

let PITCH_WOBBLE_RANGE = 0.0...0.2
let MAX_BUNDLE_ID_LENGTH = 255
let MAX_SEEN_KEYS = 128
let MAX_SEEN_BUTTONS = 32

/// UserDefaults with defaults + clamping. Setters ignore invalid input.
final class Settings {
    private let d = UserDefaults.standard

    var enabled: Bool {
        get { d.object(forKey: "enabled") as? Bool ?? true }
        set { d.set(newValue, forKey: "enabled") }
    }
    var mouseEnabled: Bool {
        get { d.object(forKey: "mouseEnabled") as? Bool ?? true }
        set { d.set(newValue, forKey: "mouseEnabled") }
    }
    var keyboardVolume: Double { // falls back to the v0.1 "volume" key
        get { d.object(forKey: "keyboardVolume") as? Double ?? d.object(forKey: "volume") as? Double ?? 0.7 }
        set { if newValue.isFinite { d.set(min(max(newValue, 0), 1), forKey: "keyboardVolume") } }
    }
    var mouseVolume: Double {
        get { d.object(forKey: "mouseVolume") as? Double ?? 0.6 }
        set { if newValue.isFinite { d.set(min(max(newValue, 0), 1), forKey: "mouseVolume") } }
    }
    var pitchWobble: Double {
        get { d.object(forKey: "pitchWobble") as? Double ?? 0.04 }
        set { if newValue.isFinite { d.set(min(max(newValue, PITCH_WOBBLE_RANGE.lowerBound), PITCH_WOBBLE_RANGE.upperBound), forKey: "pitchWobble") } }
    }
    /// May be a built-in recipe id or "custom.<slug>"; callers resolve packs. Falls back to the v0.1 "profile" key.
    var keyboardProfileId: String { d.string(forKey: "keyboardProfile") ?? d.string(forKey: "profile") ?? RECIPES[0].id }
    var mouseProfileId: String { d.string(forKey: "mouseProfile") ?? MOUSE_RECIPES[0].id }
    var keyboardProfile: Recipe { RECIPES.first { $0.id == keyboardProfileId } ?? RECIPES[0] }
    var mouseProfile: Recipe { MOUSE_RECIPES.first { $0.id == mouseProfileId } ?? MOUSE_RECIPES[0] }
    func setKeyboardProfile(_ id: String, custom: Set<String> = []) {
        if RECIPES.contains(where: { $0.id == id }) || custom.contains(id) { d.set(id, forKey: "keyboardProfile") }
    }
    func setMouseProfile(_ id: String, custom: Set<String> = []) {
        if MOUSE_RECIPES.contains(where: { $0.id == id }) || custom.contains(id) { d.set(id, forKey: "mouseProfile") }
    }

    var room: Double {
        get { d.object(forKey: "room") as? Double ?? 0.25 }
        set { if newValue.isFinite { d.set(min(max(newValue, 0), 1), forKey: "room") } }
    }
    var deckEnabled: Bool {
        get { d.object(forKey: "deckEnabled") as? Bool ?? true }
        set { d.set(newValue, forKey: "deckEnabled") }
    }
    /// Seeded with ⌘C/⌘V/⌘Z/⌘S once; after that the user owns the list (deleting a default sticks).
    var moments: [Moment] {
        get {
            guard d.bool(forKey: "momentsSeeded") else { return DEFAULT_MOMENTS }
            return d.data(forKey: "moments").flatMap { try? JSONDecoder().decode([Moment].self, from: $0) } ?? []
        }
        set {
            do {
                d.set(try JSONEncoder().encode(newValue), forKey: "moments")
                d.set(true, forKey: "momentsSeeded")
            } catch { NSLog("MechForAll: couldn't save moments: \(error)") }
        }
    }

    var tricksEnabled: Bool {
        get { d.object(forKey: "tricksEnabled") as? Bool ?? true }
        set { d.set(newValue, forKey: "tricksEnabled") }
    }
    /// One trick per trigger+gesture. Stored as JSON; unreadable data means "no tricks", never a crash.
    var tricks: [Trick] {
        get {
            let stored = d.data(forKey: "tricks").flatMap { try? JSONDecoder().decode([Trick].self, from: $0) } ?? []
            let triggers = trickTriggers(extraButtons: seenButtons)
            return stored.filter { t in triggers.contains { $0.id == t.trigger && $0.gestures.contains(t.gesture) } } // e.g. old fn+hold
        }
        set {
            do { d.set(try JSONEncoder().encode(newValue), forKey: "tricks") } catch { NSLog("MechForAll: couldn't save tricks: \(error)") }
        }
    }
    func setTrick(_ trick: Trick?, trigger: String, gesture: Gesture) {
        tricks = tricks.filter { !($0.trigger == trigger && $0.gesture == gesture) } + (trick.map { [$0] } ?? [])
    }

    /// Every key code / extra mouse button ever pressed, so the desk can draw what these devices really have.
    var seenKeys: [Int] { (d.array(forKey: "seenKeys") as? [Int] ?? []).filter { (0...127).contains($0) } }
    var seenButtons: [Int] { (d.array(forKey: "seenButtons") as? [Int] ?? []).filter(EXTRA_BUTTON_RANGE.contains) }
    func setSeen(keys: Set<Int>) { d.set(Array(keys.filter { (0...127).contains($0) }.sorted().prefix(MAX_SEEN_KEYS)), forKey: "seenKeys") }
    func setSeen(buttons: Set<Int>) { d.set(Array(buttons.filter(EXTRA_BUTTON_RANGE.contains).sorted().prefix(MAX_SEEN_BUTTONS)), forKey: "seenButtons") }

    var mutedApps: Set<String> { Set(d.stringArray(forKey: "mutedApps") ?? []) }
    func setApp(_ bundleId: String, muted: Bool) {
        guard isValidBundleId(bundleId) else { return }
        let next = muted ? mutedApps.union([bundleId]) : mutedApps.subtracting([bundleId])
        d.set(next.sorted(), forKey: "mutedApps")
    }
}

func isValidBundleId(_ id: String) -> Bool {
    !id.isEmpty && id.count <= MAX_BUNDLE_ID_LENGTH
        && id.unicodeScalars.allSatisfy { CharacterSet.alphanumerics.contains($0) || ".-_".unicodeScalars.contains($0) }
}
