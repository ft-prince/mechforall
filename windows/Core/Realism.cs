// Where a sound sits in the stereo field (port of macos/Realism.swift): each key is panned by its physical
// column, so typing sweeps left → right like a real keyboard in front of you.
namespace MechForAll;

public static class Realism
{
    const float STEREO_WIDTH = 0.7f; // pan = (x − 0.5) × width, so the outermost keys sit at ±0.35
    public const float MOUSE_PAN = 0.45f; // mouse lives to the right of the keyboard

    static readonly int[][] ANSI_ROWS =
    [
        [53, 122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111],
        [50, 18, 19, 20, 21, 23, 22, 26, 28, 25, 29, 27, 24, 51],
        [48, 12, 13, 14, 15, 17, 16, 32, 34, 31, 35, 33, 30, 42],
        [57, 0, 1, 2, 3, 5, 4, 38, 40, 37, 41, 39, 36],
        [56, 6, 7, 8, 9, 11, 45, 46, 43, 47, 44, 60],
        [63, 59, 58, 55, 49, 54, 61, 123, 126, 125, 124],
    ];

    static readonly Dictionary<int, float> KEY_X = ANSI_ROWS
        .SelectMany(row => row.Select((code, i) => (code, x: (i + 0.5f) / row.Length)))
        .GroupBy(p => p.code).ToDictionary(g => g.Key, g => g.First().x);

    /// Unknown keys (numpad, media) sit in the middle.
    public static float KeyPan(int keyCode) => (KEY_X.GetValueOrDefault(keyCode, 0.5f) - 0.5f) * STEREO_WIDTH;
}
