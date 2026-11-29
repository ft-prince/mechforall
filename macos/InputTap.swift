import CoreGraphics
import Foundation

private let SCROLL_THROTTLE_SECONDS = 0.025

/// Listens (read-only) to every keyboard and mouse, any brand, any app.
/// Needs macOS "Input Monitoring" permission. Only sees key codes / buttons, never what you type.
final class InputTap {
    var onKey: ((_ keyCode: Int, _ isDown: Bool) -> Void)?
    var onMouse: ((_ button: MouseButton, _ isDown: Bool) -> Void)?
    var onScroll: ((_ direction: Int) -> Void)?
    private var port: CFMachPort?
    private var source: CFRunLoopSource?
    private var heldModifiers = Set<Int>()
    private var lastScrollAt = 0.0

    var isRunning: Bool { port != nil }

    /// macOS lets a tap start without Input Monitoring but then silently drops *keyboard* events
    /// (mouse still flows), so `isRunning` alone can't tell us keys are audible. Ask TCC directly.
    static var canHearKeys: Bool { CGPreflightListenEventAccess() }

    /// Recreate the tap, e.g. after Input Monitoring was granted while we were running.
    func restart() -> Bool {
        if let port {
            CGEvent.tapEnable(tap: port, enable: false)
            CFMachPortInvalidate(port)
        }
        if let source { CFRunLoopRemoveSource(CFRunLoopGetMain(), source, .commonModes) }
        port = nil
        source = nil
        heldModifiers = []
        return start()
    }

    /// Returns false when permission isn't granted yet; safe to call again later.
    func start() -> Bool {
        guard port == nil else { return true }
        let types: [CGEventType] = [.keyDown, .keyUp, .flagsChanged, .leftMouseDown, .leftMouseUp, .rightMouseDown,
                                    .rightMouseUp, .otherMouseDown, .otherMouseUp, .scrollWheel]
        let mask = types.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
        guard let port = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: .listenOnly,
                                           eventsOfInterest: mask, callback: inputTapCallback,
                                           userInfo: Unmanaged.passUnretained(self).toOpaque()) else { return false }
        // ponytail: tap runs on the main run loop; move to its own thread if UI work ever delays clicks.
        let source = CFMachPortCreateRunLoopSource(nil, port, 0)
        CFRunLoopAddSource(CFRunLoopGetMain(), source, .commonModes)
        self.source = source
        CGEvent.tapEnable(tap: port, enable: true)
        self.port = port
        return true
    }

    fileprivate func handle(_ type: CGEventType, _ event: CGEvent) {
        switch type {
        case .tapDisabledByTimeout, .tapDisabledByUserInput:
            if let port { CGEvent.tapEnable(tap: port, enable: true) }
        case .keyDown where event.getIntegerValueField(.keyboardEventAutorepeat) == 0:
            onKey?(keyCode(event), true)
        case .keyUp:
            onKey?(keyCode(event), false)
        case .flagsChanged: // modifiers only report "changed", so track up/down ourselves
            let code = keyCode(event)
            let isDown = heldModifiers.insert(code).inserted
            if !isDown { heldModifiers.remove(code) }
            onKey?(code, isDown)
        case .leftMouseDown: onMouse?(.left, true)
        case .leftMouseUp: onMouse?(.left, false)
        case .rightMouseDown: onMouse?(.right, true)
        case .rightMouseUp: onMouse?(.right, false)
        case .otherMouseDown: onMouse?(.middle, true) // middle + side buttons
        case .otherMouseUp: onMouse?(.middle, false)
        case .scrollWheel: scroll(event)
        default: break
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
    if let refcon { Unmanaged<InputTap>.fromOpaque(refcon).takeUnretainedValue().handle(type, event) }
    return Unmanaged.passUnretained(event)
}
