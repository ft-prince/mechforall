import Cocoa
import WebKit

private let WINDOW_SIZE = NSSize(width: 1200, height: 760)
private let WINDOW_MIN_SIZE = NSSize(width: 1040, height: 660) // the smallest size the UI is laid out for
private let DRAG_STRIP_HEIGHT: CGFloat = 28 // top band of the web UI acts as a title bar (the UI keeps it free of controls)
private let PERMISSION_RETRY_SECONDS = 1.5   // while a permission is missing: notice the grant quickly
private let PERMISSION_SETTLED_SECONDS = 10.0 // everything granted: just catch a later revoke
private let MENU_SLIDER_WIDTH: CGFloat = 190
private let MENU_INSET: CGFloat = 20
/// ⌃⌥⌘M toggles all sounds from anywhere (M = key code 46). Fixed on purpose; shown in the UI as a hint.
let MUTE_HOTKEY = (keyCode: 46, modifiers: ["cmd", "ctrl", "opt"])
private let ROOM_COLOR = NSColor(red: 0xd9 / 255.0, green: 0xd8 / 255.0, blue: 0xd3 / 255.0, alpha: 1) // the UI's ground, shown before it paints
private let INPUT_MONITORING_URL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")!
private let PORTFOLIO_URL = URL(string: "https://ftprince.in")!

/// The web UI covers the whole window, so let its top strip drag the window.
final class DragWebView: WKWebView {
    override func mouseDown(with event: NSEvent) {
        let y = convert(event.locationInWindow, from: nil).y
        if (isFlipped ? y : bounds.height - y) < DRAG_STRIP_HEIGHT { window?.performDrag(with: event) } else { super.mouseDown(with: event) }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuDelegate, WKScriptMessageHandler {
    var window: NSWindow!
    private var webView: WKWebView!
    private var statusItem: NSStatusItem!
    let sound = SoundEngine()
    let packs = PackLibrary()
    let deck = MemeDeck()
    var moments: [Moment] = []
    var momentThrottle = MomentThrottle()
    var momentPreviews: [String: String] = [:]
    private let tap = InputTap()
    let settings = Settings()
    let tricks = TrickEngine()
    private let front = FrontApp()
    private var keyCount = 0
    private var clickCount = 0
    var knownKeys = Set<Int>()     // in-memory copy of settings.seenKeys (Devices.swift)
    var knownButtons = Set<Int>()  // in-memory copy of settings.seenButtons

    // MARK: lifecycle

    func applicationDidFinishLaunching(_ notification: Notification) {
        let startHidden = launchedAsLoginItem
        buildMainMenu()
        buildWindow()
        buildStatusItem()
        tap.onKey = { [weak self] code, down in self?.keyEvent(code, isDown: down, echo: true) }
        tap.onMouse = { [weak self] button, number, down in self?.mouseEvent(button, number: number, isDown: down, echo: true) }
        knownKeys = Set(settings.seenKeys)
        knownButtons = Set(settings.seenButtons)
        tap.onScroll = { [weak self] dir in self?.scrollEvent(dir, echo: true) }
        tap.onKeyCombo = { [weak self] code, flags in self?.keyCombo(code, flags) }
        moments = settings.moments
        sound.room = settings.room
        tap.filter = { [weak self] event in self?.tricks.handle(event) ?? false }
        tricks.onFire = { [weak self] trick in self?.fireTrick(trick) }
        tricks.onRecorded = { [weak self] code, mods in self?.pushJSON("recorded", ["keyCode": code, "modifiers": mods]) }
        configureTricks()
        front.onChange = { [weak self] in self?.pushState() }
        startTapWhenPermitted()
        warmVoices()
        if startHidden { NSApp.setActivationPolicy(.accessory) } else { showWindow() }
    }

    /// Started by the login item (not by the user): stay in the menu bar, don't pop a window.
    private var launchedAsLoginItem: Bool {
        let event = NSAppleEventManager.shared().currentAppleEvent
        return event?.eventID == kAEOpenApplication
            && event?.paramDescriptor(forKeyword: keyAEPropData)?.enumCodeValue == keyAELaunchedAsLogInItem
    }

    /// Closing the window leaves a pure menu bar app (no Dock icon, no ⌘-Tab entry) that keeps clacking.
    func windowWillClose(_ notification: Notification) {
        NSApp.setActivationPolicy(.accessory)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false } // keep clacking from the menu bar

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showWindow(); return true
    }

    func windowDidChangeOcclusionState(_ notification: Notification) {
        if isUIVisible { pushState() } // refresh counters after being hidden
    }

    private var canHearKeys = false
    private(set) var canControl = false // Accessibility: tricks may swallow / post events

    /// Mouse events flow without permission, keys don't: keep checking until macOS says keys are allowed.
    private func startTapWhenPermitted() {
        if !InputTap.canHearKeys { CGRequestListenEventAccess() } // registers us in Input Monitoring + prompts once
        _ = tap.start()
        canHearKeys = InputTap.canHearKeys
        canControl = InputTap.canControl
        tricks.canSwallow = tap.isActive
        pushState()
        schedulePermissionCheck()
    }

    /// Polls fast while something is missing, slowly once all is granted (a revoke still gets noticed).
    private func schedulePermissionCheck() {
        let settled = canHearKeys && canControl && tap.isRunning
        Timer.scheduledTimer(withTimeInterval: settled ? PERMISSION_SETTLED_SECONDS : PERMISSION_RETRY_SECONDS, repeats: false) { [weak self] _ in
            self?.recheckPermission()
            self?.schedulePermissionCheck()
        }
    }

    private func recheckPermission() {
        let granted = InputTap.canHearKeys, trusted = InputTap.canControl
        guard granted != canHearKeys || trusted != canControl || !tap.isRunning else { return }
        canHearKeys = granted
        canControl = trusted
        _ = tap.restart() // a tap created before the grant may keep missing keys; trust decides active vs listen-only
        tricks.canSwallow = tap.isActive
        pushState()
    }

    /// Menu bar, a trick or ⌃⌥⌘M. Shows a deck card so you get feedback even with the window closed.
    func toggleSounds() {
        settings.setEnabled(!settings.enabled)
        deck.show(caption: settings.enabled ? "sounds on ✦" : "shh… sounds off", imageURL: nil)
        pushState()
    }

    /// Pre-render the selected voices off the main thread so the first press of a key never synthesizes
    /// inside the event tap; buffers of voices no longer selected are dropped (bounded memory).
    func warmVoices() {
        let k = settings.keyboardProfile, m = settings.mouseProfile
        sound.forget { key in
            (key.hasPrefix("k/") && !key.hasPrefix("k/\(k.id)/")) || (key.hasPrefix("m/") && !key.hasPrefix("m/\(m.id)/"))
                || (key.hasPrefix("p/") && !key.hasPrefix("p/\(self.settings.keyboardProfileId)/") && !key.hasPrefix("p/\(self.settings.mouseProfileId)/"))
        }
        var items: [(String, () -> [Float])] = []
        for cls in KeyClass.allCases { for down in [true, false] { for v in 0..<VARIANTS_PER_CLASS {
            items.append((keySoundKey(k, cls, down, v), { synthesize(k, keyClass: cls, isDown: down, variant: v) }))
        } } }
        for v in 0..<MOUSE_VARIANTS {
            items.append((mouseSoundKey(m, "scroll", v), { synthesize(m, mouse: .scroll, variant: v) }))
            for b in MouseButton.allCases { for down in [true, false] {
                items.append((mouseSoundKey(m, "\(b)/\(down)", v), { synthesize(m, mouse: .click(b, isDown: down), variant: v) }))
            } }
        }
        sound.warm(items)
    }

    private func keySoundKey(_ r: Recipe, _ cls: KeyClass, _ down: Bool, _ v: Int) -> String { "k/\(r.id)/\(cls)/\(down)/\(v)" }
    private func mouseSoundKey(_ r: Recipe, _ key: String, _ v: Int) -> String { "m/\(r.id)/\(key)/\(v)" }

    // MARK: input -> sound

    var isUIVisible: Bool { window.isVisible && window.occlusionState.contains(.visible) }
    var isQuietHere: Bool { front.currentBundleId.map(settings.mutedApps.contains) ?? false }
    private func canPlay(mouse: Bool) -> Bool { settings.enabled && (!mouse || settings.mouseEnabled) && !isQuietHere }

    private func keyEvent(_ code: Int, isDown: Bool, echo: Bool) {
        if isDown { keyCount += 1 }
        if isDown && echo { learnKey(code) }
        if canPlay(mouse: false) && !playKeyboardPack(code: code, isDown: isDown) {
            let r = settings.keyboardProfile, cls = keyClass(for: code), v = variant(for: code)
            sound.play(keySoundKey(r, cls, isDown, v), volume: Float(settings.keyboardVolume), wobble: Float(settings.pitchWobble),
                       pan: keyPan(code)) {
                synthesize(r, keyClass: cls, isDown: isDown, variant: v)
            }
        }
        if echo && isUIVisible { js("mech.key(\(code), \(isDown), \(keyCount))") }
    }

    private func mouseEvent(_ button: MouseButton, number: Int? = nil, isDown: Bool, echo: Bool) {
        if isDown { clickCount += 1 }
        if isDown, let number { learnButton(number) }
        playMouse(.click(button, isDown: isDown), key: "\(button)/\(isDown)")
        if echo && isUIVisible { js("mech.mouse('\(uiButtonName(button, number: number))', \(isDown), \(clickCount))") }
    }

    private func scrollEvent(_ direction: Int, echo: Bool) {
        playMouse(.scroll, key: "scroll")
        if echo && isUIVisible { js("mech.scroll(\(direction))") }
    }

    private func playMouse(_ s: MouseSound, key: String) {
        guard canPlay(mouse: true) else { return }
        let r = settings.mouseProfile, v = Int.random(in: 0..<MOUSE_VARIANTS)
        guard !playMousePack(s, variant: v) else { return }
        sound.play(mouseSoundKey(r, key, v), volume: Float(settings.mouseVolume), wobble: Float(settings.pitchWobble), pan: MOUSE_PAN) {
            synthesize(r, mouse: s, variant: v)
        }
    }

    // MARK: bridge (JS -> native). Everything from the web view is validated here.

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        let bool = body["value"] as? Bool, number = body["value"] as? Double, string = body["value"] as? String
        switch cmd {
        case "ready": break
        case "setEnabled": if let bool { settings.setEnabled(bool) }
        case "setMouseEnabled": if let bool { settings.setMouseEnabled(bool) }
        case "setKeyboardProfile": if let string { settings.setKeyboardProfile(string, custom: customKeyboardIds) }
        case "setMouseProfile": if let string { settings.setMouseProfile(string, custom: customMouseIds) }
        // Mixer sliders: the UI already shows the new value, so no full state push per drag tick.
        case "setRoom": if let number { settings.room = number; sound.room = settings.room }; return
        case "setKeyboardVolume": if let number { settings.setKeyboardVolume(number) }; return
        case "setMouseVolume": if let number { settings.setMouseVolume(number) }; return
        case "setPitchWobble": if let number { settings.setPitchWobble(number) }; return
        case "setLaunchAtLogin": if let bool { setLaunchAtLogin(bool) }
        case "restartInput": return // Windows only (its hooks can be reinstalled); macOS rechecks permissions by itself
        case "press":
            if let code = body["code"] as? Int, (0...127).contains(code), let down = body["down"] as? Bool { keyEvent(code, isDown: down, echo: false) }
            return
        case "mousePress":
            if let raw = body["button"] as? String, let button = MouseButton(rawValue: raw), let down = body["down"] as? Bool {
                mouseEvent(button, isDown: down, echo: false)
            }
            return
        case "mouseScroll": scrollEvent(1, echo: false); return
        case "listApps": pushApps(); return
        case "setAppMuted":
            if let id = body["bundleId"] as? String, isValidBundleId(id), let muted = body["muted"] as? Bool {
                settings.setApp(id, muted: muted)
                pushApps()
            }
        case "openPermissions":
            CGRequestListenEventAccess()
            NSWorkspace.shared.open(INPUT_MONITORING_URL)
            return
        case "openPortfolio": NSWorkspace.shared.open(PORTFOLIO_URL); return
        default:
            guard let changed = handleTrickCommand(cmd, body) ?? handlePackCommand(cmd, body) ?? handleMomentCommand(cmd, body) else {
                NSLog("MechForAll: unknown bridge command \(cmd)")
                return
            }
            if !changed { return }
        }
        pushState()
    }

    // MARK: native -> JS

    func js(_ call: String) {
        webView?.evaluateJavaScript("window.mech && \(call)")
    }

    func pushJSON(_ fn: String, _ value: Any) {
        guard let data = try? JSONSerialization.data(withJSONObject: value), let json = String(data: data, encoding: .utf8) else { return }
        js("mech.\(fn)(\(json))")
    }

    private func pushApps() { pushJSON("apps", appList(muted: settings.mutedApps)) }

    func pushState() {
        packs.warm(settings.keyboardProfileId) // no-ops for built-in voices and already-warm packs
        packs.warm(settings.mouseProfileId)
        warmVoices()                            // no-op once the selected voices are cached
        let muted = settings.mutedApps
        let other = front.lastOther
        let frontApp: Any = other.map { app -> [String: Any] in
            let id = app.bundleIdentifier ?? ""
            return ["name": app.localizedName ?? id, "bundleId": id, "muted": muted.contains(id)]
        } ?? NSNull()
        pushJSON("state", [
            "enabled": settings.enabled, "mouseEnabled": settings.mouseEnabled,
            "keyboardProfile": currentProfileId(settings.keyboardProfileId, RECIPES, customKeyboardIds),
            "mouseProfile": currentProfileId(settings.mouseProfileId, MOUSE_RECIPES, customMouseIds),
            "keyboardVolume": settings.keyboardVolume, "mouseVolume": settings.mouseVolume, "pitchWobble": settings.pitchWobble,
            "permission": canHearKeys && tap.isRunning, "keyCount": keyCount, "clickCount": clickCount,
            "keyboardProfiles": RECIPES.map { ["id": $0.id, "name": $0.name, "family": $0.family] } + packProfiles("keyboard"),
            "mouseProfiles": MOUSE_RECIPES.map { ["id": $0.id, "name": $0.name] } + packProfiles("mouse"),
            "mutedApps": muted.sorted(), "frontApp": frontApp,
            "launchAtLogin": isLaunchAtLoginOn,
            "muteHotkey": ["keyCode": MUTE_HOTKEY.keyCode, "modifiers": MUTE_HOTKEY.modifiers],
        ].merging(trickState()) { a, _ in a }.merging(momentState()) { a, _ in a }.merging(deviceState()) { a, _ in a })
        statusItem?.button?.appearsDisabled = !settings.enabled
    }

    // MARK: window + menus

    private func buildWindow() {
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "mech")
        webView = DragWebView(frame: NSRect(origin: .zero, size: WINDOW_SIZE), configuration: config)
        webView.setValue(false, forKey: "drawsBackground") // no white flash before the UI paints

        window = NSWindow(contentRect: NSRect(origin: .zero, size: WINDOW_SIZE),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.title = "MechForAll"
        window.backgroundColor = ROOM_COLOR
        window.contentMinSize = WINDOW_MIN_SIZE
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = webView
        window.center()

        guard let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "ui") else {
            fatalError("MechForAll: ui/index.html missing from the app bundle, rebuild with ./build.sh")
        }
        webView.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
    }

    @objc private func showWindow() {
        NSApp.setActivationPolicy(.regular) // back in the Dock while the window is open
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
    }

    private func buildMainMenu() {
        let appMenu = NSMenu()
        appMenu.addItem(withTitle: "About MechForAll", action: #selector(NSApplication.orderFrontStandardAboutPanel(_:)), keyEquivalent: "")
        appMenu.addItem(.separator())
        appMenu.addItem(withTitle: "Hide MechForAll", action: #selector(NSApplication.hide(_:)), keyEquivalent: "h")
        appMenu.addItem(withTitle: "Quit MechForAll", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "q")
        let windowMenu = NSMenu(title: "Window")
        windowMenu.addItem(withTitle: "Close", action: #selector(NSWindow.performClose(_:)), keyEquivalent: "w")
        windowMenu.addItem(withTitle: "Minimize", action: #selector(NSWindow.performMiniaturize(_:)), keyEquivalent: "m")

        let main = NSMenu()
        for sub in [appMenu, windowMenu] {
            let item = NSMenuItem()
            item.submenu = sub
            main.addItem(item)
        }
        NSApp.mainMenu = main
    }

    private func buildStatusItem() {
        statusItem = NSStatusBar.system.statusItem(withLength: NSStatusItem.squareLength)
        statusItem.button?.image = NSImage(systemSymbolName: "keyboard", accessibilityDescription: "MechForAll")
        statusItem.button?.appearsDisabled = !settings.enabled
        let menu = NSMenu()
        menu.delegate = self
        statusItem.menu = menu
    }

    private func item(_ title: String, _ action: Selector, on: Bool = false, value: String? = nil) -> NSMenuItem {
        let item = NSMenuItem(title: title, action: action, keyEquivalent: "")
        item.target = self
        item.state = on ? .on : .off
        item.representedObject = value
        return item
    }

    private func submenu(_ title: String, _ profiles: [(id: String, name: String)], selected: String, _ action: Selector) -> NSMenuItem {
        let parent = NSMenuItem(title: title, action: nil, keyEquivalent: "")
        parent.submenu = NSMenu()
        profiles.forEach { parent.submenu!.addItem(item($0.name, action, on: $0.id == selected, value: $0.id)) }
        return parent
    }

    /// The stored id, unless it points at a pack that's gone: then the first built-in voice.
    private func currentProfileId(_ id: String, _ recipes: [Recipe], _ custom: Set<String>) -> String {
        recipes.contains { $0.id == id } || custom.contains(id) ? id : recipes[0].id
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let soundsOn = item("Sounds On", #selector(toggleEnabled), on: settings.enabled)
        soundsOn.keyEquivalent = "m"                                    // display only: ⌃⌥⌘M works system-wide
        soundsOn.keyEquivalentModifierMask = [.control, .option, .command]
        menu.addItem(soundsOn)
        menu.addItem(volumeItem())
        menu.addItem(item("Mouse Sounds", #selector(toggleMouse), on: settings.mouseEnabled))
        menu.addItem(item("Tricks On", #selector(toggleTricks), on: settings.tricksEnabled))
        if let app = front.lastOther, let id = app.bundleIdentifier {
            menu.addItem(item("Mute in \(app.localizedName ?? id)", #selector(toggleMuteApp(_:)), on: settings.mutedApps.contains(id), value: id))
        }
        menu.addItem(.separator())
        let keyboard = RECIPES.map { ($0.id, $0.name) } + packs.profiles(device: "keyboard")
        let mouse = MOUSE_RECIPES.map { ($0.id, $0.name) } + packs.profiles(device: "mouse")
        menu.addItem(submenu("Keyboard", keyboard, selected: settings.keyboardProfileId, #selector(pickKeyboard(_:))))
        menu.addItem(submenu("Mouse", mouse, selected: settings.mouseProfileId, #selector(pickMouse(_:))))
        menu.addItem(item("Meme Deck", #selector(toggleDeck), on: settings.deckEnabled))
        menu.addItem(.separator())
        menu.addItem(item("Start at Login", #selector(toggleLaunchAtLogin), on: isLaunchAtLoginOn))
        menu.addItem(item("Open MechForAll…", #selector(showWindow)))
        menu.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
    }

    /// Keyboard volume right in the menu bar menu, so quick changes never need the window.
    private func volumeItem() -> NSMenuItem {
        let label = NSTextField(labelWithString: "Keyboard volume")
        label.font = .menuFont(ofSize: NSFont.smallSystemFontSize)
        label.textColor = .secondaryLabelColor
        label.frame = NSRect(x: MENU_INSET, y: 26, width: MENU_SLIDER_WIDTH, height: 16)
        let slider = NSSlider(value: settings.keyboardVolume, minValue: 0, maxValue: 1, target: self, action: #selector(menuVolumeChanged(_:)))
        slider.isContinuous = true
        slider.frame = NSRect(x: MENU_INSET, y: 4, width: MENU_SLIDER_WIDTH, height: 22)
        slider.setAccessibilityLabel("Keyboard volume")
        let box = NSView(frame: NSRect(x: 0, y: 0, width: MENU_SLIDER_WIDTH + MENU_INSET * 2, height: 46))
        box.addSubview(label)
        box.addSubview(slider)
        let item = NSMenuItem()
        item.view = box
        return item
    }

    @objc private func menuVolumeChanged(_ slider: NSSlider) { settings.setKeyboardVolume(slider.doubleValue) }

    func menuDidClose(_ menu: NSMenu) {
        if isUIVisible { pushState() } // the window's slider catches up with the menu's
    }

    @objc private func toggleEnabled() { toggleSounds() }
    @objc private func toggleMouse() { settings.setMouseEnabled(!settings.mouseEnabled); pushState() }
    @objc private func toggleLaunchAtLogin() { setLaunchAtLogin(!isLaunchAtLoginOn); pushState() }
    @objc private func toggleTricks() { settings.tricksEnabled.toggle(); configureTricks(); pushState() }
    @objc private func toggleMuteApp(_ sender: NSMenuItem) {
        guard let id = sender.representedObject as? String else { return }
        settings.setApp(id, muted: !settings.mutedApps.contains(id))
        pushState()
        pushApps()
    }
    @objc private func toggleDeck() { settings.deckEnabled.toggle(); pushState() }
    @objc private func pickKeyboard(_ sender: NSMenuItem) {
        if let id = sender.representedObject as? String { settings.setKeyboardProfile(id, custom: customKeyboardIds); pushState() }
    }
    @objc private func pickMouse(_ sender: NSMenuItem) {
        if let id = sender.representedObject as? String { settings.setMouseProfile(id, custom: customMouseIds); pushState() }
    }
}

if CommandLine.arguments.contains("--selftest") { runSelfTest() }

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
