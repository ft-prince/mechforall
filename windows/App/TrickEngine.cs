// Turns raw input into trick gestures (port of macos/Tricks.swift). Mouse buttons with tricks are swallowed
// and re-posted when the gesture turns out to be unbound; modifier keys are only observed, never swallowed.
namespace MechForAll;

sealed class TrickEngine
{
    const int TIMER_SLACK_MS = 2;

    public Action<Trick>? OnFire;
    public Action<int, string[]>? OnRecorded;
    /// Handle() runs inside the input hook: anything slow (actions, SendInput replays, UI) is posted out.
    public Action<Action> Post = action => action();
    Trick[] tricks = [];
    readonly Dictionary<int, MouseGestureDetector> mouse = [];
    readonly Dictionary<int, KeyGestureDetector> keys = [];
    readonly HashSet<int> swallowedDown = []; // only swallow an up whose down we swallowed
    readonly Dictionary<int, (int X, int Y)> downAt = [];
    readonly Dictionary<string, System.Windows.Forms.Timer> timers = [];
    public bool IsRecording { get; private set; }

    public void Configure(Trick[] list, bool enabled)
    {
        tricks = list;
        foreach (var t in timers.Values) t.Dispose();
        timers.Clear();
        mouse.Clear();
        keys.Clear();
        swallowedDown.Clear();
        if (!enabled) return;
        double doubleWindow = Native.GetDoubleClickTime() / 1000.0;
        foreach (var t in TrickCatalog.TRIGGERS)
        {
            var bound = list.Where(x => x.Trigger == t.Id).Select(x => x.Gesture).ToHashSet();
            if (bound.Count == 0) continue;
            if (t.ButtonNumber is { } n) mouse[n] = new MouseGestureDetector(bound, doubleWindow);
            if (t.KeyCode is { } k) keys[k] = new KeyGestureDetector(bound);
        }
    }

    public void StartRecording() => IsRecording = true; // Windows can always swallow keys: no permission to check
    public void StopRecording() => IsRecording = false;

    /// Returns true to swallow the event.
    public bool Handle(InputEvent e)
    {
        double now = InputHook.Now;
        switch (e)
        {
            case InputEvent.KeyDown k:
                CancelKeys(except: null);
                if (!IsRecording) return false;
                IsRecording = false;
                Post(() => OnRecorded?.Invoke(k.Code, k.Modifiers));
                return true;
            case InputEvent.Modifier m:
                CancelKeys(except: m.Code); // Ctrl + Shift together is a chord, not a tap
                if (!keys.TryGetValue(m.Code, out var kd)) return false;
                Emit(m.IsDown ? kd.Down(now) : kd.Up(now), $"key.{m.Code}", null);
                ScheduleKey(m.Code, kd.Deadline, now);
                return false;
            case InputEvent.Drag d:
                if (!swallowedDown.Contains(d.ButtonNumber) || !downAt.TryGetValue(d.ButtonNumber, out var start)
                    || !mouse.TryGetValue(d.ButtonNumber, out var dd) || !dd.IsUndecided
                    || !GestureTiming.IsDrag(start.X, start.Y, d.X, d.Y)) return false;
                // They wanted the real button (drag-to-pan, right-drag in games): hand it back, untouched from here on.
                dd.Cancel();
                swallowedDown.Remove(d.ButtonNumber);
                Schedule($"m{d.ButtonNumber}", null, now, () => { });
                int pressed = d.ButtonNumber;
                Post(() => TrickRunner.ReplayDown(pressed, start.X, start.Y));
                return false;
            case InputEvent.Mouse b:
                if (b.IsDown) CancelKeys(except: null);
                if (!mouse.TryGetValue(b.ButtonNumber, out var md)) return false;
                if (b.IsDown) { swallowedDown.Add(b.ButtonNumber); downAt[b.ButtonNumber] = (b.X, b.Y); }
                else if (!swallowedDown.Remove(b.ButtonNumber)) return false;
                Emit(b.IsDown ? md.Down(now) : md.Up(now), TriggerId(b.ButtonNumber), b.ButtonNumber);
                ScheduleMouse(b.ButtonNumber, md.Deadline, now);
                return true;
            default:
                return false;
        }
    }

    // ---------- timers ----------

    void ScheduleMouse(int n, double? deadline, double now) => Schedule($"m{n}", deadline, now, () =>
    {
        if (!mouse.TryGetValue(n, out var d)) return;
        double t = InputHook.Now;
        Emit(d.Timeout(t), TriggerId(n), n);
        ScheduleMouse(n, d.Deadline, t);
    });

    void ScheduleKey(int code, double? deadline, double now) => Schedule($"k{code}", deadline, now, () =>
    {
        if (!keys.TryGetValue(code, out var d)) return;
        double t = InputHook.Now;
        Emit(d.Timeout(t), $"key.{code}", null);
        ScheduleKey(code, d.Deadline, t);
    });

    void Schedule(string id, double? deadline, double now, Action fire)
    {
        if (timers.Remove(id, out var old)) old.Dispose();
        if (deadline is not { } at) return;
        var timer = new System.Windows.Forms.Timer { Interval = Math.Max(1, (int)Math.Ceiling((at - now) * 1000) + TIMER_SLACK_MS) };
        timer.Tick += (_, _) =>
        {
            timer.Dispose();
            if (timers.TryGetValue(id, out var current) && current == timer) timers.Remove(id);
            fire();
        };
        timers[id] = timer;
        timer.Start();
    }

    // ---------- helpers ----------

    void CancelKeys(int? except)
    {
        foreach (var (k, d) in keys) if (k != except) d.Cancel();
    }

    static string TriggerId(int n) => TrickCatalog.TRIGGERS.FirstOrDefault(t => t.ButtonNumber == n)?.Id ?? "";

    void Emit(GestureOutput[] outputs, string trigger, int? buttonNumber)
    {
        foreach (var o in outputs)
        {
            if (o.IsReplay) { if (buttonNumber is { } n) Post(() => TrickRunner.ReplayClick(n)); continue; }
            if (tricks.FirstOrDefault(t => t.Trigger == trigger && t.Gesture == o.Fired) is { } trick) Post(() => OnFire?.Invoke(trick));
        }
    }
}
