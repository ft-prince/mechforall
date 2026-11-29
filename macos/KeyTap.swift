import CoreGraphics
import Foundation

/// Listens (read-only) to every key on every keyboard, any brand, any app.
/// Needs macOS "Input Monitoring" permission. Never sees or stores *what* you type beyond the key code.
final class KeyTap {
    var onKey: ((_ keyCode: Int, _ isDown: Bool) -> Void)?
    private var port: CFMachPort?
    private var heldModifiers = Set<Int>()

    var isRunning: Bool { port != nil }

    /// Returns false when permission isn't granted yet; safe to call again later.
    func start() -> Bool {
        guard port == nil else { return true }
        let types: [CGEventType] = [.keyDown, .keyUp, .flagsChanged]
        let mask = types.reduce(CGEventMask(0)) { $0 | (1 << $1.rawValue) }
        guard let port = CGEvent.tapCreate(tap: .cgSessionEventTap, place: .headInsertEventTap, options: .listenOnly,
                                           eventsOfInterest: mask, callback: keyTapCallback,
                                           userInfo: Unmanaged.passUnretained(self).toOpaque()) else { return false }
        // ponytail: tap runs on the main run loop; move to its own thread if UI work ever delays clicks.
        CFRunLoopAddSource(CFRunLoopGetMain(), CFMachPortCreateRunLoopSource(nil, port, 0), .commonModes)
        CGEvent.tapEnable(tap: port, enable: true)
        self.port = port
        return true
    }

    fileprivate func handle(_ type: CGEventType, _ event: CGEvent) {
        let code = Int(event.getIntegerValueField(.keyboardEventKeycode))
        switch type {
        case .tapDisabledByTimeout, .tapDisabledByUserInput:
            if let port { CGEvent.tapEnable(tap: port, enable: true) }
        case .keyDown where event.getIntegerValueField(.keyboardEventAutorepeat) == 0:
            onKey?(code, true)
        case .keyUp:
            onKey?(code, false)
        case .flagsChanged: // modifiers only report "changed", so track up/down ourselves
            let isDown = heldModifiers.insert(code).inserted
            if !isDown { heldModifiers.remove(code) }
            onKey?(code, isDown)
        default:
            break
        }
    }
}

private func keyTapCallback(proxy: CGEventTapProxy, type: CGEventType, event: CGEvent, refcon: UnsafeMutableRawPointer?) -> Unmanaged<CGEvent>? {
    if let refcon { Unmanaged<KeyTap>.fromOpaque(refcon).takeUnretainedValue().handle(type, event) }
    return Unmanaged.passUnretained(event)
}
