import CoreGraphics
import Foundation

// Pure gesture state machines. No timers, no events: the caller feeds timestamps (seconds),
// schedules a timer for `deadline`, and calls `timeout(now:)` when it fires. Fully selftestable.

enum Gesture: String, CaseIterable, Codable { case click, double, hold }

let HOLD_SECONDS = 0.45
let MOUSE_DOUBLE_SECONDS = 0.28 // default; the engine passes the system double-click speed, clamped
let MOUSE_DOUBLE_RANGE = 0.2...0.35
let DRAG_CANCEL_PX = 6.0
let KEY_DOUBLE_SECONDS = 0.30
let KEY_TAP_MAX_SECONDS = 0.30

enum GestureOutput: Equatable { case fire(Gesture), replay }

/// One swallowed mouse button. Unbound gestures fall back to `.replay` (the original click is re-posted).
struct MouseGestureDetector {
    var bound: Set<Gesture>
    let doubleWindow: Double
    private enum Phase { case idle, down(at: Double), waiting(upAt: Double), consumeUp }
    private var phase = Phase.idle

    init(bound: Set<Gesture>, doubleWindow: Double = MOUSE_DOUBLE_SECONDS) {
        self.bound = bound
        self.doubleWindow = min(max(doubleWindow, MOUSE_DOUBLE_RANGE.lowerBound), MOUSE_DOUBLE_RANGE.upperBound)
    }

    /// Pressed and nothing decided yet: a drag now means "the user wanted the real button".
    var isUndecided: Bool { if case .down = phase { return true } else { return false } }

    mutating func cancel() { phase = .idle }

    var deadline: Double? {
        switch phase {
        case let .down(at) where bound.contains(.hold): return at + HOLD_SECONDS
        case let .waiting(upAt): return upAt + doubleWindow
        default: return nil
        }
    }

    mutating func down(now: Double) -> [GestureOutput] {
        if case .waiting = phase { // second press of a double click
            phase = .consumeUp
            return [.fire(.double)]
        }
        phase = .down(at: now)
        return []
    }

    mutating func up(now: Double) -> [GestureOutput] {
        switch phase {
        case .down:
            if bound.contains(.double) { phase = .waiting(upAt: now); return [] }
            phase = .idle
            return [singleClick]
        case .consumeUp, .idle, .waiting:
            phase = .idle
            return []
        }
    }

    mutating func timeout(now: Double) -> [GestureOutput] {
        switch phase {
        case let .down(at) where bound.contains(.hold) && now - at >= HOLD_SECONDS:
            phase = .consumeUp
            return [.fire(.hold)]
        case let .waiting(upAt) where now - upAt >= doubleWindow:
            phase = .idle
            return [singleClick]
        default:
            return []
        }
    }

    private var singleClick: GestureOutput { bound.contains(.click) ? .fire(.click) : .replay }
}

/// Moved far enough while held to count as a drag (pure, selftested).
func isDrag(from a: CGPoint, to b: CGPoint) -> Bool { hypot(b.x - a.x, b.y - a.y) > DRAG_CANCEL_PX }

/// One modifier key pressed *alone*. Never swallows; any other input cancels.
struct KeyGestureDetector {
    var bound: Set<Gesture>
    private enum Phase { case idle, down(at: Double, second: Bool, held: Bool), tapped(at: Double) }
    private var phase = Phase.idle

    init(bound: Set<Gesture>) { self.bound = bound }

    var deadline: Double? {
        switch phase {
        case let .down(at, _, held) where !held && bound.contains(.hold): return at + HOLD_SECONDS
        case let .tapped(at): return at + KEY_DOUBLE_SECONDS
        default: return nil
        }
    }

    mutating func down(now: Double) -> [GestureOutput] {
        if case let .tapped(at) = phase, now - at <= KEY_DOUBLE_SECONDS {
            phase = .down(at: now, second: true, held: false)
        } else {
            phase = .down(at: now, second: false, held: false)
        }
        return []
    }

    mutating func up(now: Double) -> [GestureOutput] {
        guard case let .down(at, second, held) = phase, !held, now - at < KEY_TAP_MAX_SECONDS else { phase = .idle; return [] }
        if second && bound.contains(.double) { phase = .idle; return [.fire(.double)] }
        phase = .tapped(at: now)
        return []
    }

    mutating func timeout(now: Double) -> [GestureOutput] {
        switch phase {
        case let .down(at, second, false) where bound.contains(.hold) && now - at >= HOLD_SECONDS:
            phase = .down(at: at, second: second, held: true)
            return [.fire(.hold)]
        case let .tapped(at) where now - at > KEY_DOUBLE_SECONDS:
            phase = .idle
            return []
        default:
            return []
        }
    }

    mutating func cancel() { phase = .idle }
}

/// Feeds scripted timelines through the detectors; part of `--selftest`.
func runGestureSelfTest() {
    typealias M = MouseGestureDetector
    func mouse(_ bound: Set<Gesture>, _ steps: [(String, Double)]) -> [GestureOutput] {
        var d = M(bound: bound), out: [GestureOutput] = []
        for (kind, t) in steps {
            switch kind {
            case "down": out += d.down(now: t)
            case "up": out += d.up(now: t)
            default: out += d.timeout(now: t)
            }
        }
        return out
    }
    precondition(mouse([.click], [("down", 0), ("up", 0.1)]) == [.fire(.click)], "mouse click")
    precondition(mouse([.hold], [("down", 0), ("up", 0.1)]) == [.replay], "unbound click replays")
    precondition(mouse([.hold], [("down", 0), ("tick", 0.46), ("up", 0.9)]) == [.fire(.hold)], "mouse hold")
    precondition(mouse([.hold], [("down", 0), ("tick", 0.3), ("up", 0.35)]) == [.replay], "early tick ignored")
    precondition(mouse([.click, .double], [("down", 0), ("up", 0.05), ("down", 0.15), ("up", 0.2)]) == [.fire(.double)], "mouse double")
    precondition(mouse([.click, .double], [("down", 0), ("up", 0.05), ("tick", 0.34)]) == [.fire(.click)], "click after double window")
    precondition(mouse([.double], [("down", 0), ("up", 0.05), ("tick", 0.34)]) == [.replay], "single replays when only double bound")
    precondition(MouseGestureDetector(bound: [], doubleWindow: 2).doubleWindow == 0.35, "double window clamped high")
    precondition(MouseGestureDetector(bound: [], doubleWindow: 0.01).doubleWindow == 0.2, "double window clamped low")
    var slow = MouseGestureDetector(bound: [.double], doubleWindow: 0.35)
    _ = slow.down(now: 0); _ = slow.up(now: 0.05)
    precondition(slow.timeout(now: 0.3).isEmpty && slow.down(now: 0.33) == [.fire(.double)], "slow double fits a wider window")
    var dragged = MouseGestureDetector(bound: [.hold])
    _ = dragged.down(now: 0)
    precondition(dragged.isUndecided, "pressed = undecided")
    dragged.cancel()
    precondition(!dragged.isUndecided && dragged.deadline == nil && dragged.up(now: 0.1).isEmpty, "cancelled drag lets the up through")
    precondition(isDrag(from: .zero, to: CGPoint(x: 5, y: 3)) == false && isDrag(from: .zero, to: CGPoint(x: 5, y: 5)), "drag threshold")

    func key(_ bound: Set<Gesture>, _ steps: [(String, Double)]) -> [GestureOutput] {
        var d = KeyGestureDetector(bound: bound), out: [GestureOutput] = []
        for (kind, t) in steps {
            switch kind {
            case "down": out += d.down(now: t)
            case "up": out += d.up(now: t)
            case "other": d.cancel()
            default: out += d.timeout(now: t)
            }
        }
        return out
    }
    precondition(key([.double], [("down", 0), ("up", 0.08), ("down", 0.2), ("up", 0.27)]) == [.fire(.double)], "key double")
    precondition(key([.double], [("down", 0), ("up", 0.08), ("tick", 0.5), ("down", 0.6), ("up", 0.65)]) == [], "key taps too far apart")
    precondition(key([.double], [("down", 0), ("other", 0.05), ("up", 0.08), ("down", 0.2), ("up", 0.27)]) == [], "⌘-C is not a tap")
    precondition(key([.hold], [("down", 0), ("tick", 0.5), ("tick", 0.9), ("up", 1.0)]) == [.fire(.hold)], "key hold fires once")
    precondition(key([.hold], [("down", 0), ("other", 0.2), ("tick", 0.5)]) == [], "hold cancelled by other key")
}
