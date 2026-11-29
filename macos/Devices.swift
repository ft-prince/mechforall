import Foundation

// Devices learn themselves: every key code and extra mouse button (gaming mice: 5…31) is remembered the
// first time it's pressed, then drawn on the desk and offered as a trick trigger. No setup, no device list.

extension AppDelegate {
    func learnKey(_ code: Int) {
        guard (0...127).contains(code), knownKeys.count < MAX_SEEN_KEYS, knownKeys.insert(code).inserted else { return }
        settings.setSeen(keys: knownKeys)
        if isUIVisible { pushState() }
    }

    func learnButton(_ number: Int) {
        guard EXTRA_BUTTON_RANGE.contains(number), knownButtons.count < MAX_SEEN_BUTTONS, knownButtons.insert(number).inserted else { return }
        settings.setSeen(buttons: knownButtons)
        configureTricks() // the new button can get tricks right away
        pushState()
    }

    /// What the UI calls a button: left/right/middle/back/forward, or b<N> for extras.
    func uiButtonName(_ button: MouseButton, number: Int?) -> String {
        guard let number, EXTRA_BUTTON_RANGE.contains(number) else { return button.rawValue }
        return "b\(number)"
    }

    func deviceState() -> [String: Any] {
        ["detectedKeys": knownKeys.sorted(), "detectedButtons": knownButtons.sorted()]
    }
}
