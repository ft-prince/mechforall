import Cocoa

private let ICON_SIZE = 32

/// Tracks the frontmost app so sounds can stay quiet in apps the user muted (Zoom, games, …).
final class FrontApp {
    var onChange: (() -> Void)?
    private(set) var currentBundleId: String?          // actual frontmost, may be MechForAll itself
    private(set) var lastOther: NSRunningApplication?  // last frontmost app that isn't MechForAll

    init() {
        update(NSWorkspace.shared.frontmostApplication)
        NSWorkspace.shared.notificationCenter.addObserver(forName: NSWorkspace.didActivateApplicationNotification, object: nil, queue: .main) { [weak self] note in
            self?.update(note.userInfo?[NSWorkspace.applicationUserInfoKey] as? NSRunningApplication)
            self?.onChange?()
        }
    }

    private func update(_ app: NSRunningApplication?) {
        currentBundleId = app?.bundleIdentifier
        if let app, app.bundleIdentifier != Bundle.main.bundleIdentifier { lastOther = app }
    }
}

/// Running regular apps (minus us) + muted apps that aren't running, sorted by name.
func appList(muted: Set<String>) -> [[String: Any]] {
    let running = NSWorkspace.shared.runningApplications.filter {
        $0.activationPolicy == .regular && $0.bundleIdentifier != nil && $0.bundleIdentifier != Bundle.main.bundleIdentifier
    }
    var seen = Set<String>()
    var rows: [[String: Any]] = running.compactMap { app in
        guard let id = app.bundleIdentifier, seen.insert(id).inserted else { return nil }
        return ["bundleId": id, "name": app.localizedName ?? id, "icon": iconDataURL(app.icon), "muted": muted.contains(id)]
    }
    rows += muted.subtracting(seen).map { ["bundleId": $0, "name": $0, "icon": "", "muted": true] }
    return rows.sorted { ($0["name"] as! String).localizedCaseInsensitiveCompare($1["name"] as! String) == .orderedAscending }
}

func iconDataURL(_ image: NSImage?) -> String { imageDataURL(image, size: ICON_SIZE) }

/// Square PNG data URL, image aspect-fit inside (transparent edges).
func imageDataURL(_ image: NSImage?, size: Int) -> String {
    guard let image, image.size.width > 0, image.size.height > 0,
          let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8,
                                     samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
                                     bytesPerRow: 0, bitsPerPixel: 0) else { return "" }
    let side = CGFloat(size), scale = min(side / image.size.width, side / image.size.height)
    let w = image.size.width * scale, h = image.size.height * scale
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
    image.draw(in: NSRect(x: (side - w) / 2, y: (side - h) / 2, width: w, height: h))
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using: .png, properties: [:]).map { "data:image/png;base64," + $0.base64EncodedString() } ?? ""
}
