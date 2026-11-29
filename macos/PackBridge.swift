import Cocoa

/// Custom sound packs half of the JS bridge + playback routing.
extension AppDelegate {
    var customKeyboardIds: Set<String> { Set(packs.profiles(device: "keyboard").map(\.id)) }
    var customMouseIds: Set<String> { Set(packs.profiles(device: "mouse").map(\.id)) }

    func packProfiles(_ device: String) -> [[String: Any]] {
        packs.profiles(device: device).map { ["id": $0.id, "name": $0.name, "family": "custom", "custom": true] }
    }

    /// Plays from the selected custom pack. false = a built-in voice is selected, synthesize instead.
    func playKeyboardPack(code: Int, isDown: Bool) -> Bool {
        let id = settings.keyboardProfileId
        guard let pack = packs.packs[id] else { return false }
        if let slice = packSlice(pack.manifest, keyCode: code, isDown: isDown) {
            sound.play(packKey(id, slice), volume: Float(settings.keyboardVolume), wobble: Float(settings.pitchWobble), pan: keyPan(code)) {
                packs.samples(id, slice)
            }
        }
        return true
    }

    func playMousePack(_ s: MouseSound, variant v: Int) -> Bool {
        let id = settings.mouseProfileId
        guard let pack = packs.packs[id] else { return false }
        if let slice = packSlice(pack.manifest, mouse: s, variant: v) {
            sound.play(packKey(id, slice), volume: Float(settings.mouseVolume), wobble: Float(settings.pitchWobble), pan: MOUSE_PAN) {
                packs.samples(id, slice)
            }
        }
        return true
    }

    private func packKey(_ id: String, _ slice: PackSlice) -> String { "p/\(id)/\(slice.file)/\(slice.start ?? -1)" }

    /// nil = not a packs command; true = state changed, push it.
    func handlePackCommand(_ cmd: String, _ body: [String: Any]) -> Bool? {
        switch cmd {
        case "importPack":
            guard let device = body["device"] as? String, ["keyboard", "mouse"].contains(device) else { return false }
            pickPack(device: device)
            return false
        case "removePack":
            guard let id = body["id"] as? String, packs.packs[id] != nil else { return false }
            let name = packs.packs[id]?.manifest.name ?? "pack"
            guard packs.remove(id) else { toast("error", "Couldn't remove \(name).") ; return false }
            if settings.keyboardProfileId == id { settings.setKeyboardProfile(RECIPES[0].id) }
            if settings.mouseProfileId == id { settings.setMouseProfile(MOUSE_RECIPES[0].id) }
            sound.forget(prefix: "p/\(id)/")
            toast("ok", "Removed \(name)")
            return true
        default:
            return nil
        }
    }

    func toast(_ kind: String, _ text: String) { pushJSON("toast", ["kind": kind, "text": text]) }

    private func pickPack(device: String) {
        let panel = NSOpenPanel()
        panel.canChooseDirectories = true
        panel.canChooseFiles = true
        panel.allowsMultipleSelection = true
        panel.prompt = "Import"
        panel.message = "Pick a folder of sounds (a Mechvibes pack works too), or a few audio files."
        panel.beginSheetModal(for: window) { [weak self] response in
            guard let self, response == .OK, !panel.urls.isEmpty else { return }
            do {
                let (id, note) = try self.packs.importPack(from: panel.urls, device: device)
                if device == "keyboard" { self.settings.setKeyboardProfile(id, custom: self.customKeyboardIds) }
                else { self.settings.setMouseProfile(id, custom: self.customMouseIds) }
                let name = self.packs.packs[id]?.manifest.name ?? "pack"
                self.toast("ok", "Added \(name) ✦" + (note.map { ", \($0)" } ?? ""))
                self.pushState()
            } catch {
                NSLog("MechForAll: pack import failed: \(error)")
                self.toast("error", (error as? LocalizedError)?.errorDescription ?? "Couldn't import that pack.")
            }
        }
    }
}
