// Listens to every keyboard and mouse, any brand, any app, via low-level hooks. Only sees key codes and
// buttons, never what you type. Windows needs no permission for this; elevated (admin) windows are the
// one blind spot unless MechForAll itself runs as admin.
using static MechForAll.Native;

namespace MechForAll;

/// Physical input after translation to macOS key codes, as the trick engine sees it.
abstract record InputEvent
{
    public sealed record KeyDown(int Code, string[] Modifiers) : InputEvent;
    public sealed record Modifier(int Code, bool IsDown) : InputEvent;
    public sealed record Mouse(int ButtonNumber, bool IsDown, int X, int Y) : InputEvent;
    public sealed record Drag(int ButtonNumber, int X, int Y) : InputEvent;
}

sealed class InputHook : IDisposable
{
    const double SCROLL_THROTTLE_SECONDS = 0.025;
    const short KEY_DOWN_BIT = unchecked((short)0x8000);
    static readonly HashSet<int> MODIFIER_CODES = [54, 55, 56, 57, 58, 59, 60, 61, 62]; // caps sounds like a modifier on macOS too

    public Action<int, bool>? OnKey;
    public Action<MouseButton, bool>? OnMouse;
    public Action<int>? OnScroll;
    /// Every non-repeat key press with its held modifiers (moments: Ctrl+C → meme card).
    public Action<int, string[]>? OnKeyCombo;
    /// Sees every physical event after sounds; return true to swallow it.
    public Func<InputEvent, bool>? Filter;
    /// Runs the On* callbacks after the hook returns. Hooks must answer fast or Windows drops them,
    /// so sound, UI and file work never happens inside the callback; only the swallow decision does.
    public Action<Action> Post = action => action();
    /// GetTickCount of the last event any hook saw, for the watchdog (Windows removes slow hooks silently).
    public uint LastEventTick { get; private set; } = (uint)Environment.TickCount;

    readonly HookProc keyProc, mouseProc; // kept alive: the GC must not collect a delegate Windows still calls
    nint keyHook, mouseHook;
    readonly HashSet<int> held = [];
    readonly HashSet<int> heldButtons = [];
    double lastScrollAt;

    public InputHook() { keyProc = KeyCallback; mouseProc = MouseCallback; }

    public bool IsRunning => keyHook != 0 && mouseHook != 0;

    public bool Start()
    {
        var module = GetModuleHandle(null);
        if (keyHook == 0) keyHook = SetWindowsHookEx(WH_KEYBOARD_LL, keyProc, module, 0);
        if (mouseHook == 0) mouseHook = SetWindowsHookEx(WH_MOUSE_LL, mouseProc, module, 0);
        if (!IsRunning) Log.Warn($"couldn't install input hooks (error {System.Runtime.InteropServices.Marshal.GetLastWin32Error()})");
        return IsRunning;
    }

    /// Reinstall both hooks (the watchdog thinks Windows dropped them).
    public bool Restart()
    {
        Dispose();
        ResetHeld();
        LastEventTick = (uint)Environment.TickCount;
        return Start();
    }

    public void Dispose()
    {
        if (keyHook != 0) UnhookWindowsHookEx(keyHook);
        if (mouseHook != 0) UnhookWindowsHookEx(mouseHook);
        keyHook = mouseHook = 0;
    }

    public static double Now => Environment.TickCount64 / 1000.0;

    /// A modifier whose key-up we never saw (Win+L, UAC, an admin window took focus) is dropped here,
    /// otherwise Ctrl would look held forever and Ctrl+C moments would stop matching.
    string[] HeldModifiers()
    {
        held.RemoveWhere(code => MODIFIER_CODES.Contains(code) && KeyMap.ToVk(code) is var vk && vk != KeyMap.UNKNOWN && (GetAsyncKeyState(vk) & KEY_DOWN_BIT) == 0);
        return KeyMap.MODIFIER_VKS.Where(kv => kv.Value.Any(vk => held.Contains(KeyMap.ToMac(vk, false)))).Select(kv => kv.Key).Order().ToArray();
    }

    nint KeyCallback(int nCode, nint wParam, nint lParam)
    {
        if (nCode < 0) return CallNextHookEx(keyHook, nCode, wParam, lParam);
        LastEventTick = (uint)Environment.TickCount;
        var k = System.Runtime.InteropServices.Marshal.PtrToStructure<KBDLLHOOKSTRUCT>(lParam);
        bool swallow = false;
        try { swallow = HandleKey(k, (int)wParam); }
        catch (Exception e) { Log.Warn("key hook: " + e); } // an exception here would kill input for the whole session
        return swallow ? 1 : CallNextHookEx(keyHook, nCode, wParam, lParam);
    }

    bool HandleKey(KBDLLHOOKSTRUCT k, int msg)
    {
        if (k.dwExtraInfo == SYNTHETIC_TAG) return false; // our own shortcuts
        int code = KeyMap.ToMac((int)k.vkCode, (k.flags & LLKHF_EXTENDED) != 0);
        if (code == KeyMap.UNKNOWN) return false;
        bool isDown = msg is WM_KEYDOWN or WM_SYSKEYDOWN;
        if (MODIFIER_CODES.Contains(code))
        {
            if (isDown == held.Contains(code)) return false; // auto-repeat of a held modifier
            if (isDown) held.Add(code); else held.Remove(code);
            Post(() => OnKey?.Invoke(code, isDown));
            return Filter?.Invoke(new InputEvent.Modifier(code, isDown)) ?? false;
        }
        if (!isDown) { held.Remove(code); Post(() => OnKey?.Invoke(code, false)); return false; }
        if (!held.Add(code)) return false; // auto-repeat: no sound, no moment, like macOS
        var mods = HeldModifiers();
        Post(() => { OnKey?.Invoke(code, true); OnKeyCombo?.Invoke(code, mods); });
        return Filter?.Invoke(new InputEvent.KeyDown(code, mods)) ?? false;
    }

    /// The app lost focus mid-press (lock screen, UAC prompt): forget what we think is held.
    public void ResetHeld() { held.Clear(); heldButtons.Clear(); }

    nint MouseCallback(int nCode, nint wParam, nint lParam)
    {
        if (nCode < 0) return CallNextHookEx(mouseHook, nCode, wParam, lParam);
        LastEventTick = (uint)Environment.TickCount;
        if ((int)wParam == WM_MOUSEMOVE && !heldButtons.Any(n => n != 0)) return CallNextHookEx(mouseHook, nCode, wParam, lParam); // hot path
        var m = System.Runtime.InteropServices.Marshal.PtrToStructure<MSLLHOOKSTRUCT>(lParam);
        bool swallow = false;
        try { swallow = HandleMouse(m, (int)wParam); }
        catch (Exception e) { Log.Warn("mouse hook: " + e); }
        return swallow ? 1 : CallNextHookEx(mouseHook, nCode, wParam, lParam);
    }

    bool HandleMouse(MSLLHOOKSTRUCT m, int msg)
    {
        if (m.dwExtraInfo == SYNTHETIC_TAG) return false; // our own replays
        int x = m.pt.X, y = m.pt.Y;
        switch (msg)
        {
            case WM_MOUSEMOVE:
                foreach (var n in heldButtons.Where(n => n != 0).ToArray()) Filter?.Invoke(new InputEvent.Drag(n, x, y));
                return false; // never swallow movement
            case WM_MOUSEWHEEL or WM_MOUSEHWHEEL:
                Scroll((short)(m.mouseData >> 16));
                return false;
        }
        var (button, number, isDown) = msg switch
        {
            WM_LBUTTONDOWN => (MouseButton.Left, 0, true), WM_LBUTTONUP => (MouseButton.Left, 0, false),
            WM_RBUTTONDOWN => (MouseButton.Right, 1, true), WM_RBUTTONUP => (MouseButton.Right, 1, false),
            WM_MBUTTONDOWN => (MouseButton.Middle, 2, true), WM_MBUTTONUP => (MouseButton.Middle, 2, false),
            WM_XBUTTONDOWN or WM_XBUTTONUP => (m.mouseData >> 16) == XBUTTON1 ? (MouseButton.Back, 3, msg == WM_XBUTTONDOWN) : (MouseButton.Forward, 4, msg == WM_XBUTTONDOWN),
            _ => (MouseButton.Left, -1, false),
        };
        if (number < 0) return false;
        if (isDown) heldButtons.Add(number); else heldButtons.Remove(number);
        Post(() => OnMouse?.Invoke(button, isDown));
        return Filter?.Invoke(new InputEvent.Mouse(number, isDown, x, y)) ?? false;
    }

    /// Wheels report 120 per notch; precision touchpads send many small deltas, so throttle like macOS does.
    void Scroll(short delta)
    {
        double now = Now;
        if (delta == 0 || now - lastScrollAt < SCROLL_THROTTLE_SECONDS) return;
        lastScrollAt = now;
        int direction = delta > 0 ? 1 : -1; // same sign as macOS's wheel delta
        Post(() => OnScroll?.Invoke(direction));
    }
}
