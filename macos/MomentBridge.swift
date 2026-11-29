import Cocoa

private let PREVIEW_SIZE = 96
private let MAX_MOMENT_FILE_BYTES = 25 * 1024 * 1024
private let FILE_PREFIX_LENGTH = 9 // "1a2b3c4d-" added so two "bruh.mp3" never collide

/// Moments (meme deck) half of the JS bridge.
extension AppDelegate {
    func keyCombo(_ code: Int, _ flags: CGEventFlags) {
        if code == MUTE_HOTKEY.keyCode && modifierNames(flags) == MUTE_HOTKEY.modifiers && !tricks.isRecording {
            toggleSounds() // works while muted too; never swallowed
            return
        }
        guard settings.enabled, settings.deckEnabled, !isQuietHere, !tricks.isRecording else { return }
        let now = ProcessInfo.processInfo.systemUptime
        for m in momentsMatching(moments, keyCode: code, modifiers: modifierNames(flags)) where momentThrottle.allow(m.id, now: now) {
            fireMoment(m)
        }
    }

    func fireMoment(_ m: Moment) {
        let volume = Float(settings.keyboardVolume)
        if let p = m.soundPath, MomentFiles.contains(p) {
            sound.playSolo("moment/\(m.id)/\(p)", volume: volume) {
                conditioned(decodeAudio(URL(fileURLWithPath: p)) ?? [], maxSeconds: MOMENT_SOUND_SECONDS)
            }
        } else {
            sound.playSolo("moment/jingle", volume: volume) { synthesizeJingle() }
        }
        deck.show(caption: m.caption, imageURL: m.imagePath.flatMap { MomentFiles.contains($0) ? URL(fileURLWithPath: $0) : nil })
        if isUIVisible { js("mech.momentFired('\(m.id)')") } // id is [a-z0-9-] (validated)
    }

    /// nil = not a moments command; true = state changed, push it.
    func handleMomentCommand(_ cmd: String, _ body: [String: Any]) -> Bool? {
        let id = body["id"] as? String
        switch cmd {
        case "saveMoment":
            guard let raw = body["moment"] as? [String: Any], let m = validMoment(raw, existing: moments) else {
                toast("error", "That moment needs a shortcut and a caption (60 letters max).")
                return false
            }
            let old = moments.first { $0.id == m.id }
            saveMoments(old == nil ? moments + [m] : moments.map { $0.id == m.id ? m : $0 })
            for p in [old?.soundPath, old?.imagePath].compactMap({ $0 }) where p != m.soundPath && p != m.imagePath { deleteIfOrphan(p) }
            sound.forget(prefix: "moment/\(m.id)/")
            return true
        case "removeMoment":
            guard let id, let old = moments.first(where: { $0.id == id }) else { return false }
            saveMoments(moments.filter { $0.id != id })
            [old.soundPath, old.imagePath].compactMap { $0 }.forEach(deleteIfOrphan)
            return true
        case "setMomentEnabled":
            guard let id, let value = body["value"] as? Bool, moments.contains(where: { $0.id == id }) else { return false }
            saveMoments(moments.map { $0.id == id ? Moment(id: $0.id, keyCode: $0.keyCode, modifiers: $0.modifiers, caption: $0.caption,
                                                            soundPath: $0.soundPath, imagePath: $0.imagePath, enabled: value) : $0 })
            return true
        case "testMoment":
            if let id, let m = moments.first(where: { $0.id == id }) { fireMoment(m) }
            return false
        case "setDeckEnabled":
            guard let value = body["value"] as? Bool else { return false }
            settings.deckEnabled = value
            return true
        case "pickMomentFile":
            guard let kind = body["kind"] as? String, ["sound", "image"].contains(kind) else { return false }
            pickMomentFile(kind)
            return false
        default:
            return nil
        }
    }

    func momentState() -> [String: Any] {
        [
            "room": settings.room, "deckEnabled": settings.deckEnabled,
            "moments": moments.map { m -> [String: Any] in
                ["id": m.id, "keyCode": m.keyCode, "modifiers": m.modifiers, "caption": m.caption, "enabled": m.enabled,
                 "soundName": displayName(m.soundPath), "imageName": displayName(m.imagePath), "imagePreview": preview(m.imagePath)]
            },
        ]
    }

    func saveMoments(_ list: [Moment]) {
        moments = list
        settings.moments = list
    }

    // MARK: files

    private func displayName(_ path: String?) -> String {
        guard let path else { return "" }
        return String(URL(fileURLWithPath: path).lastPathComponent.dropFirst(FILE_PREFIX_LENGTH))
    }

    private func preview(_ path: String?) -> String {
        guard let path, MomentFiles.contains(path) else { return "" }
        if let hit = momentPreviews[path] { return hit }
        let url = imageDataURL(NSImage(contentsOf: URL(fileURLWithPath: path)), size: PREVIEW_SIZE)
        momentPreviews[path] = url
        return url
    }

    private func deleteIfOrphan(_ path: String) {
        guard MomentFiles.contains(path), !moments.contains(where: { $0.soundPath == path || $0.imagePath == path }) else { return }
        try? FileManager.default.removeItem(atPath: path)
        momentPreviews[path] = nil
    }

    private func pickMomentFile(_ kind: String) {
        let panel = NSOpenPanel()
        panel.allowedContentTypes = kind == "sound" ? [.audio] : [.image]
        panel.allowsMultipleSelection = false
        panel.prompt = "Use"
        panel.beginSheetModal(for: window) { [weak self] response in
            guard let self, response == .OK, let url = panel.url else { return }
            if let error = self.copyMomentFile(url, kind: kind) { self.toast("error", error) }
        }
    }

    /// Copies a picked file into our moments folder and hands the UI its path. Returns a friendly error, or nil.
    private func copyMomentFile(_ url: URL, kind: String) -> String? {
        let ext = url.pathExtension.lowercased()
        if kind == "sound" && ext == "ogg" { return PackError.ogg.errorDescription }
        guard (kind == "sound" ? PACK_AUDIO_EXTENSIONS : MOMENT_IMAGE_EXTENSIONS).contains(ext) else { return "That file type isn't supported." }
        guard ((try? url.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0) <= MAX_MOMENT_FILE_BYTES else { return "Keep it under 25 MB, please." }
        let fm = FileManager.default
        let safeName = String(url.lastPathComponent.drop { $0 == "." }.prefix(80))
        let dest = MomentFiles.root.appendingPathComponent("\(UUID().uuidString.prefix(8).lowercased())-\(safeName)")
        do {
            try fm.createDirectory(at: MomentFiles.root, withIntermediateDirectories: true)
            try fm.copyItem(at: url, to: dest)
        } catch {
            NSLog("MechForAll: couldn't copy moment file: \(error)")
            return "Couldn't copy that file."
        }
        let image = kind == "image" ? NSImage(contentsOf: dest) : nil
        let playable = kind == "sound" ? decodeAudio(dest).map { !conditioned($0).isEmpty } ?? false : image != nil
        guard playable else {
            try? fm.removeItem(at: dest)
            return kind == "sound" ? PackError.undecodable(url.lastPathComponent).errorDescription : "Couldn't open that image."
        }
        let preview = kind == "image" ? imageDataURL(image, size: PREVIEW_SIZE) : ""
        if kind == "image" { momentPreviews[dest.path] = preview }
        pushJSON("pickedMomentFile", ["kind": kind, "path": dest.path, "name": url.lastPathComponent, "preview": preview])
        return nil
    }
}
