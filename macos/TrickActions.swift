import Cocoa

/// Synthesized events carry this in `.eventSourceUserData` so our own tap ignores them.
let SYNTHETIC_EVENT_TAG: Int64 = 0x4D_4641_4C4C // "MFALL"

private let MISSION_CONTROL = "/System/Applications/Mission Control.app/Contents/MacOS/Mission Control"
private let MODIFIER_FLAGS: [String: CGEventFlags] = ["cmd": .maskCommand, "opt": .maskAlternate, "ctrl": .maskControl, "shift": .maskShift]
private enum Key { static let leftBracket: CGKeyCode = 33, rightBracket: CGKeyCode = 30, c: CGKeyCode = 8, v: CGKeyCode = 9,
                   z: CGKeyCode = 6, five: CGKeyCode = 23, q: CGKeyCode = 12,
                   equals: CGKeyCode = 24, minus: CGKeyCode = 27, zero: CGKeyCode = 29 }
private enum Aux { static let soundUp: Int32 = 0, soundDown: Int32 = 1, mute: Int32 = 7, play: Int32 = 16, next: Int32 = 17, previous: Int32 = 18 }

// MARK: - Model

struct TrickAction: Codable, Equatable {
    var kind: String
    var keyCode: Int?
    var modifiers: [String]?
    var path: String?
    var name: String?
}

struct Trick: Codable, Equatable {
    var trigger: String
    var gesture: Gesture
    var action: TrickAction
}

struct TrickTrigger {
    let id: String, name: String, gestures: [Gesture]
    var buttonNumber: Int64? = nil // mouse
    var keyCode: Int? = nil        // modifier key
    var device: String { buttonNumber == nil ? "key" : "mouse" }
}

let TRICK_TRIGGERS: [TrickTrigger] = [
    TrickTrigger(id: "mouse.middle", name: "Middle button", gestures: [.click, .double, .hold], buttonNumber: 2),
    TrickTrigger(id: "mouse.back", name: "Back button", gestures: [.click, .double, .hold], buttonNumber: 3),
    TrickTrigger(id: "mouse.forward", name: "Forward button", gestures: [.click, .double, .hold], buttonNumber: 4),
    TrickTrigger(id: "mouse.right", name: "Right button", gestures: [.hold], buttonNumber: 1), // left is never remappable
    TrickTrigger(id: "key.54", name: "Right ⌘", gestures: [.double, .hold], keyCode: 54),
    TrickTrigger(id: "key.61", name: "Right ⌥", gestures: [.double, .hold], keyCode: 61),
    TrickTrigger(id: "key.60", name: "Right ⇧", gestures: [.double, .hold], keyCode: 60),
    TrickTrigger(id: "key.62", name: "Right ⌃", gestures: [.double, .hold], keyCode: 62),
    TrickTrigger(id: "key.63", name: "fn", gestures: [.double], keyCode: 63), // holding fn/globe belongs to macOS (emoji, dictation)
]

/// Mouse buttons past back/forward (gaming mice). They appear once pressed; see Devices.swift.
let EXTRA_BUTTON_RANGE = 5...31

/// The fixed triggers + one per detected extra mouse button (`mouse.b<N>`, any gesture).
func trickTriggers(extraButtons: [Int]) -> [TrickTrigger] {
    TRICK_TRIGGERS + Set(extraButtons.filter(EXTRA_BUTTON_RANGE.contains)).sorted().map {
        TrickTrigger(id: "mouse.b\($0)", name: "Button \($0)", gestures: [.click, .double, .hold], buttonNumber: Int64($0))
    }
}

let TRICK_ACTIONS: [(kind: String, name: String, group: String)] = [
    ("missionControl", "Mission Control", "windows"), ("appExpose", "App Exposé", "windows"), ("showDesktop", "Show Desktop", "windows"),
    ("back", "Back (⌘[)", "navigate"), ("forward", "Forward (⌘])", "navigate"),
    ("playPause", "Play / Pause", "media"), ("nextTrack", "Next Track", "media"), ("prevTrack", "Previous Track", "media"),
    ("volumeUp", "Volume Up", "media"), ("volumeDown", "Volume Down", "media"), ("mute", "Mute", "media"),
    ("zoomIn", "Zoom In (⌘+)", "view"), ("zoomOut", "Zoom Out (⌘−)", "view"), ("zoomReset", "Actual Size (⌘0)", "view"),
    ("copy", "Copy", "edit"), ("paste", "Paste", "edit"), ("undo", "Undo", "edit"), ("screenshot", "Screenshot (⇧⌘5)", "edit"),
    ("lockScreen", "Lock Screen (⌃⌘Q)", "system"), ("toggleSounds", "Toggle MechForAll sounds", "system"),
    ("openApp", "Open App…", "apps"), ("shortcut", "Keyboard Shortcut…", "apps"),
]

// MARK: - Validation (everything from JS passes through here)

func validTrick(trigger: String, gesture: String, action: [String: Any], extraButtons: [Int] = []) -> Trick? {
    guard let t = trickTriggers(extraButtons: extraButtons).first(where: { $0.id == trigger }), let g = Gesture(rawValue: gesture), t.gestures.contains(g),
          let kind = action["kind"] as? String, TRICK_ACTIONS.contains(where: { $0.kind == kind }) else { return nil }
    var a = TrickAction(kind: kind)
    switch kind {
    case "shortcut":
        guard let code = action["keyCode"] as? Int, (0...127).contains(code) else { return nil }
        let mods = action["modifiers"] as? [String] ?? []
        guard mods.allSatisfy({ MODIFIER_FLAGS[$0] != nil }) else { return nil }
        a.keyCode = code
        a.modifiers = Array(Set(mods)).sorted()
    case "openApp":
        guard let path = action["path"] as? String, isAppBundle(path) else { return nil }
        a.path = path
        a.name = FileManager.default.displayName(atPath: path).replacingOccurrences(of: ".app", with: "")
    default:
        break
    }
    return Trick(trigger: t.id, gesture: g, action: a)
}

func isAppBundle(_ path: String) -> Bool {
    var isDir: ObjCBool = false
    return path.hasSuffix(".app") && FileManager.default.fileExists(atPath: path, isDirectory: &isDir) && isDir.boolValue
}

func modifierNames(_ flags: CGEventFlags) -> [String] {
    MODIFIER_FLAGS.filter { flags.contains($0.value) }.map(\.key).sorted()
}

// MARK: - Running actions

/// `toggleSounds` is app state, so the caller supplies it.
func runTrickAction(_ action: TrickAction, toggleSounds: () -> Void) {
    switch action.kind {
    case "missionControl": launch(MISSION_CONTROL, [])
    case "appExpose": launch(MISSION_CONTROL, ["2"])
    case "showDesktop": launch(MISSION_CONTROL, ["1"])
    case "back": postKey(Key.leftBracket, .maskCommand)
    case "forward": postKey(Key.rightBracket, .maskCommand)
    case "playPause": postAux(Aux.play)
    case "nextTrack": postAux(Aux.next)
    case "prevTrack": postAux(Aux.previous)
    case "volumeUp": postAux(Aux.soundUp)
    case "volumeDown": postAux(Aux.soundDown)
    case "mute": postAux(Aux.mute)
    case "zoomIn": postKey(Key.equals, .maskCommand) // ⌘= is what apps bind as "⌘+"
    case "zoomOut": postKey(Key.minus, .maskCommand)
    case "zoomReset": postKey(Key.zero, .maskCommand)
    case "copy": postKey(Key.c, .maskCommand)
    case "paste": postKey(Key.v, .maskCommand)
    case "undo": postKey(Key.z, .maskCommand)
    case "screenshot": postKey(Key.five, [.maskCommand, .maskShift])
    case "lockScreen": postKey(Key.q, [.maskCommand, .maskControl])
    case "toggleSounds": toggleSounds()
    case "openApp":
        guard let path = action.path, isAppBundle(path) else { return NSLog("MechForAll: trick app missing: \(action.path ?? "-")") }
        NSWorkspace.shared.openApplication(at: URL(fileURLWithPath: path), configuration: .init()) { _, error in
            if let error { NSLog("MechForAll: couldn't open \(path): \(error)") }
        }
    case "shortcut":
        guard let code = action.keyCode else { return }
        let flags = (action.modifiers ?? []).compactMap { MODIFIER_FLAGS[$0] }.reduce(CGEventFlags()) { $0.union($1) }
        postKey(CGKeyCode(code), flags)
    default:
        NSLog("MechForAll: unknown trick action \(action.kind)")
    }
}

private func launch(_ path: String, _ args: [String]) {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: path)
    p.arguments = args
    do { try p.run() } catch { NSLog("MechForAll: couldn't launch \(path): \(error)") }
}

private func tagged(_ e: CGEvent?) -> CGEvent? {
    e?.setIntegerValueField(.eventSourceUserData, value: SYNTHETIC_EVENT_TAG)
    return e
}

private func postKey(_ code: CGKeyCode, _ flags: CGEventFlags) {
    let src = CGEventSource(stateID: .hidSystemState)
    for down in [true, false] {
        let e = tagged(CGEvent(keyboardEventSource: src, virtualKey: code, keyDown: down))
        e?.flags = flags
        e?.post(tap: .cghidEventTap)
    }
}

/// Media / volume keys are "system defined" aux events, not normal key codes.
private func postAux(_ key: Int32) {
    for down in [true, false] {
        let state: Int32 = down ? 0xA : 0xB
        let event = NSEvent.otherEvent(with: .systemDefined, location: .zero, modifierFlags: NSEvent.ModifierFlags(rawValue: UInt(state) << 8),
                                       timestamp: 0, windowNumber: 0, context: nil, subtype: 8,
                                       data1: Int((key << 16) | (state << 8)), data2: -1)
        event?.cgEvent?.post(tap: .cghidEventTap)
    }
}

/// Re-post a click we swallowed but didn't need (unbound gesture), at the current pointer location.
func replayClick(buttonNumber: Int64) {
    let src = CGEventSource(stateID: .hidSystemState)
    let location = CGEvent(source: nil)?.location ?? .zero
    let isRight = buttonNumber == 1
    let types: [CGEventType] = isRight ? [.rightMouseDown, .rightMouseUp] : [.otherMouseDown, .otherMouseUp]
    for type in types {
        let e = tagged(CGEvent(mouseEventSource: src, mouseType: type, mouseCursorPosition: location, mouseButton: isRight ? .right : .center))
        e?.setIntegerValueField(.mouseEventButtonNumber, value: buttonNumber)
        e?.post(tap: .cghidEventTap)
    }
}

/// A held trick button turned into a drag: give the app the real press, where it actually happened.
func replayDown(buttonNumber: Int64, at location: CGPoint) {
    let isRight = buttonNumber == 1
    let e = tagged(CGEvent(mouseEventSource: CGEventSource(stateID: .hidSystemState), mouseType: isRight ? .rightMouseDown : .otherMouseDown,
                           mouseCursorPosition: location, mouseButton: isRight ? .right : .center))
    e?.setIntegerValueField(.mouseEventButtonNumber, value: buttonNumber)
    e?.post(tap: .cghidEventTap)
}

/// Part of `--selftest`: the JS boundary rejects bad tricks.
func runTrickValidationSelfTest() {
    precondition(validTrick(trigger: "mouse.middle", gesture: "click", action: ["kind": "missionControl"]) != nil, "valid trick")
    precondition(validTrick(trigger: "mouse.right", gesture: "click", action: ["kind": "copy"]) == nil, "right click is hold-only")
    precondition(validTrick(trigger: "mouse.left", gesture: "hold", action: ["kind": "copy"]) == nil, "left is never remappable")
    precondition(validTrick(trigger: "key.54", gesture: "click", action: ["kind": "copy"]) == nil, "keys have no click")
    precondition(validTrick(trigger: "key.54", gesture: "double", action: ["kind": "rm -rf"]) == nil, "unknown kind")
    precondition(validTrick(trigger: "key.54", gesture: "double", action: ["kind": "shortcut", "keyCode": 200]) == nil, "keyCode range")
    precondition(validTrick(trigger: "key.54", gesture: "double", action: ["kind": "shortcut", "keyCode": 8, "modifiers": ["hyper"]]) == nil, "bad modifier")
    precondition(validTrick(trigger: "key.54", gesture: "hold", action: ["kind": "shortcut", "keyCode": 8, "modifiers": ["cmd", "cmd"]])?.action.modifiers == ["cmd"], "dedup modifiers")
    precondition(validTrick(trigger: "key.61", gesture: "hold", action: ["kind": "openApp", "path": "/etc/passwd"]) == nil, "openApp needs an .app")
    precondition(validTrick(trigger: "key.63", gesture: "hold", action: ["kind": "copy"]) == nil, "fn is double-tap only")
    precondition(validTrick(trigger: "key.63", gesture: "double", action: ["kind": "zoomIn"]) != nil, "zoom actions exist")
    precondition(Set(TRICK_ACTIONS.map(\.kind)).count == TRICK_ACTIONS.count, "action kinds unique")
    precondition(validTrick(trigger: "mouse.b7", gesture: "hold", action: ["kind": "copy"]) == nil, "undetected extra button")
    precondition(validTrick(trigger: "mouse.b7", gesture: "hold", action: ["kind": "copy"], extraButtons: [7]) != nil, "detected extra button")
    precondition(Array(trickTriggers(extraButtons: [4, 32, 6, 6]).dropFirst(TRICK_TRIGGERS.count).map(\.id)) == ["mouse.b6"], "extras range + dedupe")
}
