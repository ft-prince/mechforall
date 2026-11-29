import Cocoa
import UniformTypeIdentifiers

private let ACCESSIBILITY_URL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility")!
private let AX_PROMPT_KEY = "AXTrustedCheckOptionPrompt" // kAXTrustedCheckOptionPrompt, spelled out to dodge the C global

/// Tricks half of the JS bridge. Everything from the web view is validated before it touches settings.
extension AppDelegate {
    func configureTricks() {
        tricks.configure(tricks: settings.tricks, enabled: settings.tricksEnabled, extraButtons: Array(knownButtons))
    }

    func fireTrick(_ trick: Trick) {
        runTrickAction(trick.action) { [weak self] in
            guard let self else { return }
            self.settings.enabled.toggle()
            self.pushState()
        }
        if isUIVisible { js("mech.trickFired('\(trick.trigger)', '\(trick.gesture.rawValue)')") } // ids come from our catalog
    }

    /// nil = not a tricks command; true = state changed, push it.
    func handleTrickCommand(_ cmd: String, _ body: [String: Any]) -> Bool? {
        switch cmd {
        case "setTrick":
            guard let trigger = body["trigger"] as? String, let gesture = body["gesture"] as? String,
                  let g = Gesture(rawValue: gesture), let action = body["action"] as? [String: Any] else { return false }
            if action["kind"] as? String == "none" {
                guard trickTriggers(extraButtons: Array(knownButtons)).contains(where: { $0.id == trigger && $0.gestures.contains(g) }) else { return false }
                settings.setTrick(nil, trigger: trigger, gesture: g)
            } else {
                guard let trick = validTrick(trigger: trigger, gesture: gesture, action: action, extraButtons: Array(knownButtons)) else {
                    NSLog("MechForAll: rejected trick \(trigger)/\(gesture)")
                    return false
                }
                settings.setTrick(trick, trigger: trick.trigger, gesture: trick.gesture)
            }
            configureTricks()
            return true
        case "testTrick":
            guard let trigger = body["trigger"] as? String, let gesture = body["gesture"] as? String,
                  let trick = settings.tricks.first(where: { $0.trigger == trigger && $0.gesture.rawValue == gesture }) else { return false }
            fireTrick(trick)
            return false
        case "setTricksEnabled":
            guard let value = body["value"] as? Bool else { return false }
            settings.tricksEnabled = value
            configureTricks()
            return true
        case "openAccessibility":
            _ = AXIsProcessTrustedWithOptions([AX_PROMPT_KEY: true] as CFDictionary)
            NSWorkspace.shared.open(ACCESSIBILITY_URL)
            return false
        case "pickApp":
            pickApp()
            return false
        case "recordShortcut":
            if !tricks.startRecording() { pushJSON("recorded", ["keyCode": -1, "modifiers": [String]()]) }
            return false
        case "cancelRecord":
            tricks.stopRecording()
            return false
        default:
            return nil
        }
    }

    func trickState() -> [String: Any] {
        [
            "tricksEnabled": settings.tricksEnabled,
            "accessibility": canControl,
            "tricks": settings.tricks.map { t -> [String: Any] in ["trigger": t.trigger, "gesture": t.gesture.rawValue, "action": actionJSON(t.action)] },
            "trickActions": TRICK_ACTIONS.map { ["kind": $0.kind, "name": $0.name, "group": $0.group] },
            "trickTriggers": trickTriggers(extraButtons: Array(knownButtons)).map { ["id": $0.id, "name": $0.name, "device": $0.device, "gestures": $0.gestures.map(\.rawValue)] },
        ]
    }

    private func actionJSON(_ a: TrickAction) -> [String: Any] {
        var json: [String: Any] = ["kind": a.kind]
        if let v = a.keyCode { json["keyCode"] = v }
        if let v = a.modifiers { json["modifiers"] = v }
        if let v = a.path { json["path"] = v }
        if let v = a.name { json["name"] = v }
        return json
    }

    private func pickApp() {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = [.application]
        panel.directoryURL = URL(fileURLWithPath: "/Applications")
        panel.canChooseDirectories = false
        panel.allowsMultipleSelection = false
        panel.beginSheetModal(for: window) { [weak self] response in
            guard response == .OK, let url = panel.url, isAppBundle(url.path) else { return }
            let name = FileManager.default.displayName(atPath: url.path).replacingOccurrences(of: ".app", with: "")
            self?.pushJSON("pickedApp", ["path": url.path, "name": name, "icon": iconDataURL(NSWorkspace.shared.icon(forFile: url.path))])
        }
    }
}
