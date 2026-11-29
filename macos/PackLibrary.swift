import Foundation

/// Installed packs on disk + decoded audio cache. All paths stay inside `root`.
final class PackLibrary {
    static let root = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
        .appendingPathComponent("MechForAll/packs", isDirectory: true)

    private(set) var packs: [String: (manifest: PackManifest, dir: URL)] = [:] // "custom.<slug>" → pack
    private var decoded: [String: [Float]] = [:]                                  // file path → whole file, 44.1 k mono
    private var warmed = Set<String>()

    init() { reload() }

    func reload() {
        let fm = FileManager.default
        let dirs = (try? fm.contentsOfDirectory(at: Self.root, includingPropertiesForKeys: nil, options: .skipsHiddenFiles)) ?? []
        packs = [:]
        for dir in dirs where isValidSlug(dir.lastPathComponent) {
            guard let data = try? Data(contentsOf: dir.appendingPathComponent("pack.json")),
                  let manifest = try? JSONDecoder().decode(PackManifest.self, from: data),
                  manifest.files.allSatisfy(isSafeFileName) else { continue }
            packs[CUSTOM_PREFIX + dir.lastPathComponent] = (manifest, dir)
        }
    }

    func profiles(device: String) -> [(id: String, name: String)] {
        packs.filter { $0.value.manifest.device == device }.map { ($0.key, $0.value.manifest.name) }
            .sorted { $0.name.localizedCaseInsensitiveCompare($1.name) == .orderedAscending }
    }

    /// Conditioned samples for one slice (decodes the source file once).
    func samples(_ id: String, _ slice: PackSlice) -> [Float] {
        guard let dir = packs[id]?.dir, isSafeFileName(slice.file) else { return [] }
        let url = dir.appendingPathComponent(slice.file)
        let whole: [Float]
        if let hit = decoded[url.path] { whole = hit } else {
            whole = decodeAudio(url) ?? []
            decoded[url.path] = whole
        }
        guard let start = slice.start, let duration = slice.duration else { return conditioned(whole) }
        let from = min(Int(start * SAMPLE_RATE), whole.count), to = min(from + Int(duration * SAMPLE_RATE), whole.count)
        return conditioned(Array(whole[from..<to]))
    }

    /// Decode a pack's files off the main thread so its first keypress isn't late. Idempotent.
    func warm(_ id: String) {
        guard let pack = packs[id], warmed.insert(id).inserted else { return }
        let urls = pack.manifest.files.filter(isSafeFileName).map { pack.dir.appendingPathComponent($0) }.filter { decoded[$0.path] == nil }
        DispatchQueue.global(qos: .userInitiated).async {
            let results = urls.map { ($0.path, decodeAudio($0) ?? []) }
            DispatchQueue.main.async { for (path, samples) in results where self.decoded[path] == nil { self.decoded[path] = samples } }
        }
    }

    // MARK: import / remove

    /// Copies the picked folder or files into a new pack. Returns (id, note for the user).
    func importPack(from urls: [URL], device: String) throws -> (id: String, note: String?) {
        let fm = FileManager.default
        var isDir: ObjCBool = false
        let isFolder = urls.count == 1 && fm.fileExists(atPath: urls[0].path, isDirectory: &isDir) && isDir.boolValue
        let files = isFolder
            ? (try? fm.contentsOfDirectory(at: urls[0], includingPropertiesForKeys: [.isRegularFileKey], options: .skipsHiddenFiles)) ?? []
            : urls
        let regular = files.filter { (try? $0.resourceValues(forKeys: [.isRegularFileKey]).isRegularFile) == true }
        guard regular.count <= MAX_FILES_IN_PACK,
              regular.allSatisfy({ ((try? $0.resourceValues(forKeys: [.fileSizeKey]).fileSize) ?? 0) <= MAX_BYTES_PER_FILE }) else { throw PackError.tooBig }
        let fallbackName = cleanName(isFolder ? urls[0].lastPathComponent : urls.first?.deletingLastPathComponent().lastPathComponent ?? "My pack")

        let byName = Dictionary(regular.map { ($0.lastPathComponent, $0) }, uniquingKeysWith: { a, _ in a })
        var manifest: PackManifest
        var note: String?
        if let config = regular.first(where: { $0.lastPathComponent.lowercased() == "config.json" }) {
            guard let data = try? Data(contentsOf: config), let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
                  let m = manifestFromMechvibes(json, device: device, fallbackName: fallbackName) else { throw PackError.badConfig }
            manifest = m
            for f in m.files {
                guard byName[f] != nil else { throw PackError.missing(f) }
                if (f as NSString).pathExtension.lowercased() == "ogg" { throw PackError.ogg }
            }
        } else {
            let audio = regular.filter { PACK_AUDIO_EXTENSIONS.contains($0.pathExtension.lowercased()) }
            let oggs = regular.filter { $0.pathExtension.lowercased() == "ogg" }
            guard !audio.isEmpty else { throw oggs.isEmpty ? PackError.noAudio : PackError.ogg }
            manifest = manifestFromFiles(name: fallbackName, device: device, files: audio.map(\.lastPathComponent))
            if !oggs.isEmpty { note = "skipped \(oggs.count) .ogg file\(oggs.count == 1 ? "" : "s") (convert to .wav to use them)" }
        }
        guard manifest.files.allSatisfy(isSafeFileName) else { throw PackError.badConfig }

        let slug = uniqueSlug(slugify(manifest.name))
        let dir = Self.root.appendingPathComponent(slug, isDirectory: true)
        try fm.createDirectory(at: dir, withIntermediateDirectories: true)
        do {
            for f in manifest.files { try fm.copyItem(at: byName[f]!, to: dir.appendingPathComponent(f)) }
            try JSONEncoder().encode(manifest).write(to: dir.appendingPathComponent("pack.json"))
            let id = CUSTOM_PREFIX + slug
            packs[id] = (manifest, dir)
            let probe = manifest.press.first ?? manifest.release.first ?? manifest.keyed.values.first ?? manifest.mouse.values.first { !$0.isEmpty }?.first
            if let probe, samples(id, probe).isEmpty { throw PackError.undecodable(probe.file) }
            return (id, note)
        } catch {
            try? fm.removeItem(at: dir) // never leave half a pack behind
            packs[CUSTOM_PREFIX + slug] = nil
            throw error
        }
    }

    /// Only ever deletes a direct child of our packs folder.
    func remove(_ id: String) -> Bool {
        guard id.hasPrefix(CUSTOM_PREFIX) else { return false }
        let slug = String(id.dropFirst(CUSTOM_PREFIX.count))
        let dir = Self.root.appendingPathComponent(slug, isDirectory: true).standardizedFileURL
        guard isValidSlug(slug), dir.deletingLastPathComponent().path == Self.root.standardizedFileURL.path, packs[id] != nil else { return false }
        do { try FileManager.default.removeItem(at: dir) } catch { NSLog("MechForAll: couldn't remove pack \(slug): \(error)"); return false }
        decoded = decoded.filter { !$0.key.hasPrefix(dir.path) }
        packs[id] = nil
        warmed.remove(id)
        return true
    }

    private func uniqueSlug(_ base: String) -> String {
        var slug = base, n = 2
        while FileManager.default.fileExists(atPath: Self.root.appendingPathComponent(slug).path) { slug = "\(base)-\(n)"; n += 1 }
        return slug
    }
}
