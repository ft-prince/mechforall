// Windows virtual-key codes ⇄ macOS key codes. The UI, synth, packs and moments all speak macOS
// key codes, so the Windows hook translates here once and nothing else needs to know.
// VK codes follow the active layout, so Ctrl+C means "the key labelled C" on AZERTY too.
namespace MechForAll;

public static class KeyMap
{
    public const int UNKNOWN = -1;
    const int VK_RETURN = 0x0D;
    const int MAC_KEYPAD_ENTER = 76;

    static readonly Dictionary<int, int> VK_TO_MAC = Build();

    static Dictionary<int, int> Build()
    {
        var m = new Dictionary<int, int>();
        int[] letters = [0, 11, 8, 2, 14, 3, 5, 4, 34, 38, 40, 37, 46, 45, 31, 35, 12, 15, 1, 17, 32, 9, 13, 7, 16, 6]; // A…Z
        for (int i = 0; i < 26; i++) m[0x41 + i] = letters[i];
        int[] digits = [29, 18, 19, 20, 21, 23, 22, 26, 28, 25]; // 0…9
        for (int i = 0; i < 10; i++) m[0x30 + i] = digits[i];
        int[] fkeys = [122, 120, 99, 118, 96, 97, 98, 100, 101, 109, 103, 111, 105, 107, 113, 106, 64, 79, 80, 90]; // F1…F20
        for (int i = 0; i < fkeys.Length; i++) m[0x70 + i] = fkeys[i];
        int[] numpad = [82, 83, 84, 85, 86, 87, 88, 89, 91, 92]; // numpad 0…9
        for (int i = 0; i < 10; i++) m[0x60 + i] = numpad[i];
        foreach (var (vk, mac) in new (int, int)[]
        {
            (VK_RETURN, 36), (0x09, 48), (0x20, 49), (0x08, 51), (0x1B, 53), (0x14, 57),
            (0xA0, 56), (0xA1, 60), (0x10, 56),           // shift L / R / generic
            (0xA2, 59), (0xA3, 62), (0x11, 59),           // ctrl  L / R / generic
            (0xA4, 58), (0xA5, 61), (0x12, 58),           // alt   L / R / generic (= ⌥ position)
            (0x5B, 55), (0x5C, 54), (0x5D, 110),          // win L / R (= ⌘ position), menu key
            (0xBA, 41), (0xBB, 24), (0xBC, 43), (0xBD, 27), (0xBE, 47), (0xBF, 44), (0xC0, 50),
            (0xDB, 33), (0xDC, 42), (0xDD, 30), (0xDE, 39), (0xE2, 10),
            (0x25, 123), (0x26, 126), (0x27, 124), (0x28, 125),
            (0x2D, 114), (0x2E, 117), (0x24, 115), (0x23, 119), (0x21, 116), (0x22, 121),
            (0x2C, 105), (0x91, 107), (0x13, 113), (0x90, 71),
            (0x6A, 67), (0x6B, 69), (0x6D, 78), (0x6E, 65), (0x6F, 75),
        }) m[vk] = mac;
        return m;
    }

    static readonly Dictionary<int, int> MAC_TO_VK = VK_TO_MAC
        .Where(kv => kv.Key is not (0x10 or 0x11 or 0x12)) // prefer the sided modifiers when posting
        .GroupBy(kv => kv.Value).ToDictionary(g => g.Key, g => g.First().Key);

    /// `extended` = LLKHF_EXTENDED: tells keypad Enter apart from the main Return.
    public static int ToMac(int vk, bool extended) =>
        vk == VK_RETURN && extended ? MAC_KEYPAD_ENTER : VK_TO_MAC.GetValueOrDefault(vk, UNKNOWN);

    public static int ToVk(int macCode) => MAC_TO_VK.GetValueOrDefault(macCode, UNKNOWN);

    /// Modifier names as the core stores them. On Windows: ctrl = Ctrl, opt = Alt, cmd = Win.
    public static readonly IReadOnlyDictionary<string, int[]> MODIFIER_VKS = new Dictionary<string, int[]>
    {
        ["ctrl"] = [0xA2, 0xA3], ["opt"] = [0xA4, 0xA5], ["shift"] = [0xA0, 0xA1], ["cmd"] = [0x5B, 0x5C],
    };

    public static readonly IReadOnlyDictionary<string, int> MODIFIER_POST_VK = new Dictionary<string, int>
    {
        ["ctrl"] = 0xA2, ["opt"] = 0xA4, ["shift"] = 0xA0, ["cmd"] = 0x5B,
    };
}
