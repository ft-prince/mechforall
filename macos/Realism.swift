import Foundation

// Where a sound sits in the stereo field: each key is panned by its physical column on an
// ANSI Mac board, so typing sweeps left → right like a real keyboard in front of you.

private let STEREO_WIDTH: Float = 0.7 // pan = (x − 0.5) × width, so the outermost keys sit at ±0.35
let MOUSE_PAN: Float = 0.45           // mouse lives to the right of the keyboard

/// Rows of macOS key codes, left to right.
private let ANSI_ROWS: [[Int]] = [
    [53, 122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111],
    [50, 18, 19, 20, 21, 23, 22, 26, 28, 25, 29, 27, 24, 51],
    [48, 12, 13, 14, 15, 17, 16, 32, 34, 31, 35, 33, 30, 42],
    [57, 0, 1, 2, 3, 5, 4, 38, 40, 37, 41, 39, 36],
    [56, 6, 7, 8, 9, 11, 45, 46, 43, 47, 44, 60],
    [63, 59, 58, 55, 49, 54, 61, 123, 126, 125, 124],
]

/// Key code → x position 0…1 across the board.
private let KEY_X: [Int: Float] = {
    var x: [Int: Float] = [:]
    for row in ANSI_ROWS { for (i, code) in row.enumerated() { x[code] = (Float(i) + 0.5) / Float(row.count) } }
    return x
}()

/// Unknown keys (numpad, media) sit in the middle.
func keyPan(_ keyCode: Int) -> Float { ((KEY_X[keyCode] ?? 0.5) - 0.5) * STEREO_WIDTH }

func runRealismSelfTest() {
    precondition(keyPan(53) < -0.25 && keyPan(124) > 0.25, "esc left, arrows right")
    precondition(abs(keyPan(200)) < 0.0001 && abs(keyPan(49)) < 0.1, "unknown + space stay centred")
    precondition((0...127).allSatisfy { abs(keyPan($0)) <= STEREO_WIDTH / 2 }, "pan stays in range")
}
