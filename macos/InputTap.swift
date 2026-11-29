import ApplicationServices
import CoreGraphics
import Foundation

private let SCROLL_THROTTLE_SECONDS = 0.025
private let BUTTON_BACK: Int64 = 3, BUTTON_FORWARD: Int64 = 4

/// Listens to every keyboard and mouse, any brand, any app. Only sees key codes / buttons, never what you type.
/// Listen-only by default (needs Input Monitoring); becomes an active tap that may swallow events
/// when Accessibility is trusted, which Tricks need.
final class InputTap {
    var onKey: ((_ keyCode: Int, _ isDown: Bool) -> Void)?
    /// `number` is the raw button number (0 left, 1 right, 2 middle, 3 back, 4 forward, 5+ extra buttons).
    var onMouse: ((_ button: MouseButton, _ number: Int, _ isDown: Bool) -> Void)?
    var onScroll: ((_ direction: Int) -> Void)?
    /// Every non-repeat key press with its modifiers (moments: ⌘C → meme card).
    var onKeyCombo: ((_ keyCode: Int, _ flags: CGEventFlags) -> Void)?
    /// Sees every physical event after sounds; return true to swallow (only honoured by an active tap).
    var filter: ((InputEvent) -> Bool)?
    private var port: CFMachPort?
    private var source: CFRunLoopSource?
    private var heldModifiers = Set<Int>()
    private var lastScrollAt = 0.0
    private(set) var isActive = false

    var isRunning: Bool { port != nil }

    /// macOS lets a tap start without Input Monitoring but then silently drops *keyboard* events
    /// (mouse still flows), so `isRunning` alone can't tell us keys are audible. Ask TCC directly.
    static var canHearKeys: Bool { CGPreflightListenEventAccess() }
    static var canControl: Bool { AXIsProcessTrusted() }

    /// Recreate the tap, e.g. after a permission changed while we were running.
    func restart() -> Bool {
        if let port {
            CGEvent.tapEnable(tap: port, enable: false)
            CFMachPortInvalidate(port)
        }
        if let source { CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes) }
        port = nil
        source = nil
        isActive = false
        heldModifiers = []
        return start()
    }

    /// Returns false when no tap could be created; safe to call again later.
    func start() -> Bool {
        guard port == nil else { return true }
        let types: [CGEventType] = [.keyDown, .keyUp, .flagsChanged, .leftMouseDown, .leftMouseUp, .rightMouseDown,
                                    .rightMouseUp, .otherMouseDown, .otherMouseUp, .scrollWheel,
                                    .rightMouseDragged, .otherMouseDragged] // drags: let a held trick button fall back to a real drag
        let mask = types.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
        let make = { (options: CGEventTapOptions) in
            CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: options, eventsOfInterest: mask,
                              callback: inputTapCallback, userInfo: Unmanaged.passUnretained(self).toOpaque())
        }
        let activePort = InputTap.canControl ? make(.defaultTap) : nil
        guard let port = activePort ?? make(.listenOnly) else { return false }
        isActive = activePort != nil
        // ponytail: tap runs on the main run loop; move to its own thread if UI work ever delays clicks.
        let source = CFMachPortCreateRunLoopSource(nil, port, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
        self.port = port
        self.source = source
        return true
    }

    /// Returns true when the event should be swallowed.
    fileprivate func handle(_ type: CGEventType, _ event: CGEvent) -> Bool {
        if event.getIntegerValueField(.eventSourceUserData) == SYNTHETIC_EVENT_TAG { return false } // our own replays/shortcuts
        switch type {
        case .tapDisabledByTimeout, .tapDisabledByUserInput:
            if let port { CGEvent.tapEnable(tap: port, enable: true) }
            return false
        case .keyDown:
            if event.getIntegerValueField(.keyboardEventAutorepeat) == 0 {
                onKey?(keyCode(event), true)
                onKeyCombo?(keyCode(event), event.flags)
            }
            return filter?(.keyDown(code: keyCode(event), flags: event.flags)) ?? false
        case .keyUp:
            onKey?(keyCode(event), false)
            return false
        case .flagsChanged: // modifiers only report "changed", so track up/down ourselves
            let code = keyCode(event)
            let isDown = heldModifiers.insert(code).inserted
            if !isDown { heldModifiers.remove(code) }
            onKey?(code, isDown)
            return filter?(.modifier(code: code, isDown: isDown)) ?? false
        case .leftMouseDown, .leftMouseUp:
            onMouse?(.left, 0, type == .leftMouseDown)
            return filter?(.mouse(buttonNumber: 0, isDown: type == .leftMouseDown, at: event.location)) ?? false
        case .rightMouseDown, .rightMouseUp:
            onMouse?(.right, 1, type == .rightMouseDown)
            return filter?(.mouse(buttonNumber: 1, isDown: type == .rightMouseDown, at: event.location)) ?? false
        case .otherMouseDown, .otherMouseUp:
            let number = event.getIntegerValueField(.mouseEventButtonNumber)
            let sound: MouseButton = number == 2 ? .middle : number == BUTTON_FORWARD ? .forward : .back // extras sound like side buttons
            onMouse?(sound, Int(number), type == .otherMouseDown)
            return filter?(.mouse(buttonNumber: number, isDown: type == .otherMouseDown, at: event.location)) ?? false
        case .scrollWheel:
            scroll(event)
            return false
        case .rightMouseDragged, .otherMouseDragged:
            _ = filter?(.drag(buttonNumber: event.getIntegerValueField(.mouseEventButtonNumber), at: event.location))
            return false // never swallow movement
        default:
            return false
        }
    }

    private func keyCode(_ event: CGEvent) -> Int { Int(event.getIntegerValueField(.keyboardEventKeycode)) }

    /// Real notched wheels only; trackpads / Magic Mouse scroll continuously and would machine-gun ticks.
    private func scroll(_ event: CGEvent) {
        guard event.getIntegerValueField(.scrollWheelEventIsContinuous) == 0 else { return }
        let vertical = event.getIntegerValueField(.scrollWheelEventDeltaAxis1)
        let delta = vertical != 0 ? vertical : event.getIntegerValueField(.scrollWheelEventDeltaAxis2)
        let now = ProcessInfo.processInfo.systemUptime
        guard delta != 0, now - lastScrollAt >= SCROLL_THROTTLE_SECONDS else { return }
        lastScrollAt = now
        onScroll?(delta > 0 ? 1 : -1)
    }
}

private func inputTapCallback(proxy: CGEventTapProxy, type: CGEventType, event: CGEvent, refcon: UnsafeMutableRawPointer?) -> Unmanaged<CGEvent>? {
    guard let refcon else { return Unmanaged.passUnretained(event) }
    let tap = Unmanaged<InputTap>.fromOpaque(refcon).takeUnretainedValue()
    return tap.handle(type, event) && tap.isActive ? nil : Unmanaged.passUnretained(event)
}
