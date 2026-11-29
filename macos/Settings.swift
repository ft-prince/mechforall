import Foundation

let PITCH_WOBBLE_RANGE = 0.0...0.2
let MAX_BUNDLE_ID_LENGTH = 255
let MAX_SEEN_KEYS = 128
let MAX_SEEN_BUTTONS = 32

/// UserDefaults with defaults + clamping. Setters ignore invalid input.
/// The fields read on every key press live in memory (loaded once, written through), so the
/// input path never touches UserDefaults or builds a Set per key.
final class Settings {
    private let d = UserDefaults.standard

    private(set) lazy var enabled: Bool = d.object(forKey: "enabled") as? Bool ?? true
    private(set) lazy var mouseEnabled: Bool = d.object(forKey: "mouseEnabled") as? Bool ?? true
    /// Falls back to the v0.1 "volume" key.
    private(set) lazy var keyboardVolume: Double = d.object(forKey: "keyboardVolume") as? Double ?? d.object(forKey: "volume") as? Double ?? 0.7
    private(set) lazy var mouseVolume: Double = d.object(forKey: "mouseVolume") as? Double ?? 0.6
    private(set) lazy var pitchWobble: Double = d.object(forKey: "pitchWobble") as? Double ?? 0.04
    /// May be a built-in recipe id or "custom.<slug>"; callers resolve packs. Falls back to the v0.1 "profile" key.
    private(set) lazy var keyboardProfileId: String = d.string(forKey: "keyboardProfile") ?? d.string(forKey: "profile") ?? RECIPES[0].id
    private(set) lazy var mouseProfileId: String = d.string(forKey: "mouseProfile") ?? MOUSE_RECIPES[0].id
    private(set) lazy var mutedApps: Set<String> = Set(d.stringArray(forKey: "mutedApps") ?? [])
    private(set) lazy var keyboardProfile: Recipe = recipe(keyboardProfileId, RECIPES)
    private(set) lazy var mouseProfile: Recipe = recipe(mouseProfileId, MOUSE_RECIPES)

    private func recipe(_ id: String, _ list: [Recipe]) -> Recipe { list.first { $0.id == id } ?? list[0] }

    func setEnabled(_ on: Bool) { enabled = on; d.set(on, forKey: "enabled") }
    func setMouseEnabled(_ on: Bool) { mouseEnabled = on; d.set(on, forKey: "mouseEnabled") }
    func setKeyboardVolume(_ v: Double) { if v.isFinite { keyboardVolume = min(max(v, 0), 1); d.set(keyboardVolume, forKey: "keyboardVolume") } }
    func setMouseVolume(_ v: Double) { if v.isFinite { mouseVolume = min(max(v, 0), 1); d.set(mouseVolume, forKey: "mouseVolume") } }
    func setPitchWobble(_ v: Double) {
        guard v.isFinite else { return }
        pitchWobble = min(max(v, PITCH_WOBBLE_RANGE.lowerBound), PITCH_WOBBLE_RANGE.upperBound)
        d.set(pitchWobble, forKey: "pitchWobble")
    }
    func setKeyboardProfile(_ id: String, custom: Set<String> = []) {
        guard RECIPES.contains(where: { $0.id == id }) || custom.contains(id) else { return }
        keyboardProfileId = id
        keyboardProfile = recipe(id, RECIPES)
        d.set(id, forKey: "keyboardProfile")
    }
    func setMouseProfile(_ id: String, custom: Set<String> = []) {
        guard MOUSE_RECIPES.contains(where: { $0.id == id }) || custom.contains(id) else { return }
        mouseProfileId = id
        mouseProfile = recipe(id, MOUSE_RECIPES)
        d.set(id, forKey: "mouseProfile")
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

    func setApp(_ bundleId: String, muted: Bool) {
        guard isValidBundleId(bundleId) else { return }
        mutedApps = muted ? mutedApps.union([bundleId]) : mutedApps.subtracting([bundleId])
        d.set(mutedApps.sorted(), forKey: "mutedApps")
    }
}

func isValidBundleId(_ id: String) -> Bool {
    !id.isEmpty && id.count <= MAX_BUNDLE_ID_LENGTH
        && id.unicodeScalars.allSatisfy { CharacterSet.alphanumerics.contains($0) || ".-_".unicodeScalars.contains($0) }
}
