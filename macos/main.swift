import Cocoa
import WebKit

private let WINDOW_SIZE = NSSize(width: 1040, height: 700)
private let DRAG_STRIP_HEIGHT: CGFloat = 34 // top strip of the web UI acts as a title bar
private let PERMISSION_RETRY_SECONDS = 1.5
private let MAT_COLOR = NSColor(red: 0x1d / 255.0, green: 0x4a / 255.0, blue: 0x42 / 255.0, alpha: 1)
private let INPUT_MONITORING_URL = URL(string: "x-apple.systempreferences:com.apple.preference.security?Privacy_ListenEvent")!
private let PORTFOLIO_URL = URL(string: "https://ftprince.in")!

private enum Pref { static let enabled = "enabled", volume = "volume", profile = "profile" }

/// The web UI covers the whole window, so let its top strip drag the window.
final class DragWebView: WKWebView {
    override func mouseDown(with event: NSEvent) {
        let y = convert(event.locationInWindow, from: nil).y
        if (isFlipped ? y : bounds.height - y) < DRAG_STRIP_HEIGHT { window?.performDrag(with: event) } else { super.mouseDown(with: event) }
    }
}

final class AppDelegate: NSObject, NSApplicationDelegate, NSWindowDelegate, NSMenuDelegate, WKScriptMessageHandler {
    private var window: NSWindow!
    private var webView: WKWebView!
    private var statusItem: NSStatusItem!
    private let sound = SoundEngine()
    private let tap = KeyTap()
    private let prefs = UserDefaults.standard
    private var keyCount = 0

    // MARK: settings

    private var isEnabled: Bool {
        get { prefs.object(forKey: Pref.enabled) as? Bool ?? true }
        set { prefs.set(newValue, forKey: Pref.enabled); pushState() }
    }
    private var volume: Double {
        get { prefs.object(forKey: Pref.volume) as? Double ?? 0.7 }
        set { prefs.set(min(max(newValue, 0), 1), forKey: Pref.volume); pushState() }
    }
    private var recipe: Recipe {
        RECIPES.first { $0.id == prefs.string(forKey: Pref.profile) } ?? RECIPES[0]
    }
    private func selectProfile(_ id: String) {
        guard RECIPES.contains(where: { $0.id == id }) else { return }
        prefs.set(id, forKey: Pref.profile)
        pushState()
    }

    // MARK: lifecycle

    func applicationDidFinishLaunching(_ notification: Notification) {
        buildMainMenu()
        buildWindow()
        buildStatusItem()
        tap.onKey = { [weak self] code, down in self?.keyEvent(code, isDown: down, echoToUI: true) }
        startTapWhenPermitted()
        NSApp.activate(ignoringOtherApps: true)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool { false } // keep clacking from the menu bar

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        showWindow(); return true
    }

    func windowDidChangeOcclusionState(_ notification: Notification) {
        if window.occlusionState.contains(.visible) { pushState() } // refresh counter after being hidden
    }

    private func startTapWhenPermitted() {
        let started = tap.start()
        pushState()
        guard !started else { return }
        Timer.scheduledTimer(withTimeInterval: PERMISSION_RETRY_SECONDS, repeats: false) { [weak self] _ in self?.startTapWhenPermitted() }
    }

    // MARK: keys

    private func keyEvent(_ code: Int, isDown: Bool, echoToUI: Bool) {
        if isDown { keyCount += 1 }
        if isEnabled { sound.play(recipe, keyCode: code, isDown: isDown, volume: Float(volume)) }
        guard echoToUI, window.isVisible, window.occlusionState.contains(.visible) else { return }
        webView.evaluateJavaScript("window.mech && mech.key(\(code), \(isDown), \(keyCount))")
    }

    // MARK: bridge (JS -> native). Everything from the web view is validated here.

    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
        switch cmd {
        case "ready": pushState()
        case "setEnabled": if let v = body["value"] as? Bool { isEnabled = v }
        case "setVolume": if let v = body["value"] as? Double, v.isFinite { volume = v }
        case "setProfile": if let id = body["value"] as? String { selectProfile(id) }
        case "press":
            if let code = body["code"] as? Int, (0...127).contains(code), let down = body["down"] as? Bool {
                keyEvent(code, isDown: down, echoToUI: false)
            }
        case "openPermissions":
            CGRequestListenEventAccess()
            NSWorkspace.shared.open(INPUT_MONITORING_URL)
        case "openPortfolio": NSWorkspace.shared.open(PORTFOLIO_URL)
        default: NSLog("MechForAll: unknown bridge command \(cmd)")
        }
    }

    private func pushState() {
        guard webView != nil else { return }
        let state: [String: Any] = [
            "enabled": isEnabled, "volume": volume, "profile": recipe.id, "count": keyCount,
            "permission": tap.isRunning, "profiles": RECIPES.map { ["id": $0.id, "name": $0.name] },
        ]
        guard let data = try? JSONSerialization.data(withJSONObject: state), let json = String(data: data, encoding: .utf8) else { return }
        webView.evaluateJavaScript("window.mech && mech.state(\(json))")
        statusItem?.button?.appearsDisabled = !isEnabled
    }

    // MARK: window + menus

    private func buildWindow() {
        let config = WKWebViewConfiguration()
        config.userContentController.add(self, name: "mech")
        webView = DragWebView(frame: NSRect(origin: .zero, size: WINDOW_SIZE), configuration: config)
        webView.setValue(false, forKey: "drawsBackground") // no white flash before the UI paints

        window = NSWindow(contentRect: NSRect(origin: .zero, size: WINDOW_SIZE),
                          styleMask: [.titled, .closable, .miniaturizable, .fullSizeContentView], backing: .buffered, defer: false)
        window.titlebarAppearsTransparent = true
        window.titleVisibility = .hidden
        window.title = "MechForAll"
        window.backgroundColor = MAT_COLOR
        window.isReleasedWhenClosed = false
        window.delegate = self
        window.contentView = webView
        window.center()

        guard let index = Bundle.main.url(forResource: "index", withExtension: "html", subdirectory: "ui") else {
            fatalError("MechForAll: ui/index.html missing from the app bundle, rebuild with ./build.sh")
        }
        webView.loadFileURL(index, allowingReadAccessTo: index.deletingLastPathComponent())
        window.makeKeyAndOrderFront(nil)
    }

    @objc private func showWindow() {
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
        statusItem.button?.appearsDisabled = !isEnabled
        let menu = NSMenu()
        menu.delegate = self
        statusItem.menu = menu
    }

    func menuNeedsUpdate(_ menu: NSMenu) {
        menu.removeAllItems()
        let toggle = menu.addItem(withTitle: "Sounds On", action: #selector(toggleEnabled), keyEquivalent: "")
        toggle.state = isEnabled ? .on : .off
        menu.addItem(.separator())
        for r in RECIPES {
            let item = menu.addItem(withTitle: r.name, action: #selector(pickProfile(_:)), keyEquivalent: "")
            item.representedObject = r.id
            item.state = r.id == recipe.id ? .on : .off
        }
        menu.addItem(.separator())
        menu.addItem(withTitle: "Open MechForAll…", action: #selector(showWindow), keyEquivalent: "")
        menu.addItem(withTitle: "Quit", action: #selector(NSApplication.terminate(_:)), keyEquivalent: "")
        menu.items.filter { $0.action != #selector(NSApplication.terminate(_:)) }.forEach { $0.target = self }
    }

    @objc private func toggleEnabled() { isEnabled.toggle() }
    @objc private func pickProfile(_ sender: NSMenuItem) { if let id = sender.representedObject as? String { selectProfile(id) } }
}

if CommandLine.arguments.contains("--selftest") { runSelfTest() }

let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.run()
