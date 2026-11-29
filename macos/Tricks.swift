import Cocoa

/// Physical input as seen by the tap, after modifier up/down is resolved.
enum InputEvent {
    case keyDown(code: Int, flags: CGEventFlags)
    case modifier(code: Int, isDown: Bool)
    case mouse(buttonNumber: Int64, isDown: Bool, at: CGPoint)
    case drag(buttonNumber: Int64, at: CGPoint)
}

/// Turns raw input into trick gestures. Mouse buttons with tricks are swallowed (active tap only)
/// and re-posted when the gesture turns out to be unbound; modifier keys are only observed.
final class TrickEngine {
    var onFire: ((Trick) -> Void)?
    var onRecorded: ((_ keyCode: Int, _ modifiers: [String]) -> Void)?
    /// True when the tap is active (Accessibility trusted) and may swallow events.
    var canSwallow = false
    private(set) var tricks: [Trick] = []
    private var isEnabled = true
    private var mouse: [Int64: MouseGestureDetector] = [:]
    private var keys: [Int: KeyGestureDetector] = [:]
    private var swallowedDown = Set<Int64>() // only swallow an up whose down we swallowed
    private var downAt: [Int64: CGPoint] = [:]
    private var timers: [String: Timer] = [:]
    private(set) var isRecording = false

    private var triggers = TRICK_TRIGGERS

    func configure(tricks: [Trick], enabled: Bool, extraButtons: [Int] = []) {
        self.tricks = tricks
        triggers = trickTriggers(extraButtons: extraButtons)
        isEnabled = enabled
        timers.values.forEach { $0.invalidate() }
        timers = [:]
        mouse = [:]
        keys = [:]
        guard enabled else { return }
        for t in triggers {
            let bound = Set(tricks.filter { $0.trigger == t.id }.map(\.gesture))
            guard !bound.isEmpty else { continue }
            if let n = t.buttonNumber { mouse[n] = MouseGestureDetector(bound: bound, doubleWindow: NSEvent.doubleClickInterval) }
            if let k = t.keyCode { keys[k] = KeyGestureDetector(bound: bound) }
        }
    }

    /// False when the tap can't swallow keys (no Accessibility), so the UI can say so.
    func startRecording() -> Bool {
        isRecording = canSwallow
        return isRecording
    }

    func stopRecording() { isRecording = false }

    /// Returns true to swallow the event.
    func handle(_ event: InputEvent) -> Bool {
        let now = ProcessInfo.processInfo.systemUptime
        switch event {
        case let .keyDown(code, flags):
            cancelKeys(except: nil)
            guard isRecording else { return false }
            isRecording = false
            onRecorded?(code, modifierNames(flags))
            return true
        case let .modifier(code, isDown):
            cancelKeys(except: code) // ⌘ + ⇧ together is a chord, not a tap
            guard var d = keys[code] else { return false }
            let out = isDown ? d.down(now: now) : d.up(now: now)
            keys[code] = d
            emit(out, trigger: "key.\(code)", buttonNumber: nil)
            scheduleKey(code, deadline: d.deadline, now: now)
            return false
        case let .drag(n, at):
            guard swallowedDown.contains(n), let start = downAt[n], var d = mouse[n], d.isUndecided, isDrag(from: start, to: at) else { return false }
            // They wanted the real button (drag-to-pan, right-drag in games): hand it back, untouched from here on.
            d.cancel()
            mouse[n] = d
            swallowedDown.remove(n)
            schedule("m\(n)", deadline: nil, now: now) {}
            replayDown(buttonNumber: n, at: start)
            return false
        case let .mouse(n, isDown, at):
            if isDown { cancelKeys(except: nil) }
            guard canSwallow, var d = mouse[n] else { return false }
            if isDown {
                swallowedDown.insert(n)
                downAt[n] = at
            } else if swallowedDown.remove(n) == nil {
                return false
            }
            let out = isDown ? d.down(now: now) : d.up(now: now)
            mouse[n] = d
            emit(out, trigger: triggerId(n), buttonNumber: n)
            scheduleMouse(n, deadline: d.deadline, now: now)
            return true
        }
    }

    // MARK: timers

    private func scheduleMouse(_ n: Int64, deadline: Double?, now: Double) {
        schedule("m\(n)", deadline: deadline, now: now) { [weak self] in
            guard let self, var d = self.mouse[n] else { return }
            let t = ProcessInfo.processInfo.systemUptime
            let out = d.timeout(now: t)
            self.mouse[n] = d
            self.emit(out, trigger: self.triggerId(n), buttonNumber: n)
            self.scheduleMouse(n, deadline: d.deadline, now: t)
        }
    }

    private func scheduleKey(_ code: Int, deadline: Double?, now: Double) {
        schedule("k\(code)", deadline: deadline, now: now) { [weak self] in
            guard let self, var d = self.keys[code] else { return }
            let t = ProcessInfo.processInfo.systemUptime
            let out = d.timeout(now: t)
            self.keys[code] = d
            self.emit(out, trigger: "key.\(code)", buttonNumber: nil)
            self.scheduleKey(code, deadline: d.deadline, now: t)
        }
    }

    private func schedule(_ id: String, deadline: Double?, now: Double, _ fire: @escaping () -> Void) {
        timers[id]?.invalidate()
        timers[id] = nil
        guard let deadline else { return }
        let timer = Timer(timeInterval: max(deadline - now, 0) + 0.002, repeats: false) { _ in fire() }
        RunLoop.main.add(timer, forMode: .common) // keep firing while menus are open
        timers[id] = timer
    }

    // MARK: helpers

    private func cancelKeys(except code: Int?) {
        for k in keys.keys where k != code { keys[k]?.cancel() }
    }

    private func triggerId(_ n: Int64) -> String { triggers.first { $0.buttonNumber == n }?.id ?? "" }

    private func emit(_ out: [GestureOutput], trigger: String, buttonNumber: Int64?) {
        for o in out {
            switch o {
            case let .fire(g):
                if let trick = tricks.first(where: { $0.trigger == trigger && $0.gesture == g }) { onFire?(trick) }
            case .replay:
                if let buttonNumber { replayClick(buttonNumber: buttonNumber) }
            }
        }
    }
}
