// Runs trick actions with SendInput. Everything posted is tagged so our own hook ignores it.
using System.Diagnostics;
using static MechForAll.Native;

namespace MechForAll;

static class TrickRunner
{
    const int VK_LWIN = 0x5B, VK_CONTROL = 0xA2, VK_MENU = 0xA4, VK_SHIFT = 0xA0, VK_TAB = 0x09, VK_LEFT = 0x25, VK_RIGHT = 0x27;
    const int VK_D = 0x44, VK_S = 0x53, VK_C = 0x43, VK_V = 0x56, VK_Z = 0x5A, VK_0 = 0x30, VK_PLUS = 0xBB, VK_MINUS = 0xBD;
    const int VK_VOLUME_MUTE = 0xAD, VK_VOLUME_DOWN = 0xAE, VK_VOLUME_UP = 0xAF, VK_NEXT = 0xB0, VK_PREV = 0xB1, VK_PLAY = 0xB3;

    /// `toggleSounds` is app state, so the caller supplies it.
    public static void Run(TrickAction a, Action toggleSounds)
    {
        switch (a.Kind)
        {
            case "missionControl": Chord(VK_TAB, VK_LWIN); break;
            case "showDesktop": Chord(VK_D, VK_LWIN); break;
            case "snapLeft": Chord(VK_LEFT, VK_LWIN); break;
            case "snapRight": Chord(VK_RIGHT, VK_LWIN); break;
            case "back": Chord(VK_LEFT, VK_MENU); break;
            case "forward": Chord(VK_RIGHT, VK_MENU); break;
            case "playPause": Chord(VK_PLAY); break;
            case "nextTrack": Chord(VK_NEXT); break;
            case "prevTrack": Chord(VK_PREV); break;
            case "volumeUp": Chord(VK_VOLUME_UP); break;
            case "volumeDown": Chord(VK_VOLUME_DOWN); break;
            case "mute": Chord(VK_VOLUME_MUTE); break;
            case "zoomIn": Chord(VK_PLUS, VK_CONTROL); break;
            case "zoomOut": Chord(VK_MINUS, VK_CONTROL); break;
            case "zoomReset": Chord(VK_0, VK_CONTROL); break;
            case "copy": Chord(VK_C, VK_CONTROL); break;
            case "paste": Chord(VK_V, VK_CONTROL); break;
            case "undo": Chord(VK_Z, VK_CONTROL); break;
            case "screenshot": Chord(VK_S, VK_LWIN, VK_SHIFT); break;
            case "lockScreen": LockWorkStation(); break; // Win+L can't be synthesized, the API can
            case "toggleSounds": toggleSounds(); break;
            case "openApp":
                if (a.Path is not { } path || !TrickCatalog.IsApp(path)) { Log.Warn($"trick app missing: {a.Path}"); break; }
                try { Process.Start(new ProcessStartInfo(path) { UseShellExecute = true })?.Dispose(); }
                catch (Exception e) { Log.Warn($"couldn't open {path}: {e.Message}"); }
                break;
            case "shortcut":
                if (a.KeyCode is not { } code || KeyMap.ToVk(code) is var vk && vk == KeyMap.UNKNOWN) break;
                Chord(vk, (a.Modifiers ?? []).Select(m => KeyMap.MODIFIER_POST_VK.GetValueOrDefault(m)).Where(v => v != 0).ToArray());
                break;
            default:
                Log.Warn($"unknown trick action {a.Kind}");
                break;
        }
    }

    /// Modifiers down, key down/up, modifiers up (reverse order), as one SendInput batch so nothing interleaves.
    /// The trick's own modifier (e.g. Right Shift for a hold) is usually still physically down: lift any held
    /// modifier the chord doesn't want first, so Win+← doesn't turn into Win+Shift+← (move to other monitor).
    static void Chord(int vk, params int[] modifiers)
    {
        int[] stray = ALL_MODIFIER_VKS.Where(m => !modifiers.Contains(m) && (GetAsyncKeyState(m) & KEY_DOWN_BIT) != 0).ToArray();
        Send([.. stray.Select(m => Key(m, false)), .. modifiers.Select(m => Key(m, true)), Key(vk, true), Key(vk, false),
              .. modifiers.Reverse().Select(m => Key(m, false)), .. stray.Select(m => Key(m, true))]);
    }

    static readonly int[] ALL_MODIFIER_VKS = [0xA0, 0xA1, 0xA2, 0xA3, 0xA4, 0xA5, 0x5B, 0x5C];
    const short KEY_DOWN_BIT = unchecked((short)0x8000);

    static (uint Down, uint Up, uint Data) ButtonFlags(int n) => n switch
    {
        1 => (MOUSEEVENTF_RIGHTDOWN, MOUSEEVENTF_RIGHTUP, 0u),
        3 => (MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, (uint)XBUTTON1),
        4 => (MOUSEEVENTF_XDOWN, MOUSEEVENTF_XUP, (uint)XBUTTON2),
        _ => (MOUSEEVENTF_MIDDLEDOWN, MOUSEEVENTF_MIDDLEUP, 0u),
    };

    /// Re-post a click we swallowed but didn't need (unbound gesture), at the current pointer location.
    public static void ReplayClick(int buttonNumber)
    {
        var (down, up, data) = ButtonFlags(buttonNumber);
        Send(Mouse(down, data), Mouse(up, data));
    }

    /// A held trick button turned into a drag: give the app the real press where it actually happened, like macOS.
    public static void ReplayDown(int buttonNumber, int x, int y)
    {
        var (down, _, data) = ButtonFlags(buttonNumber);
        SetCursorPos(x, y);
        Send(Mouse(down, data));
    }
}
