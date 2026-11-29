// Pure gesture state machines, ported from macos/Gestures.swift. No timers, no events: the caller feeds
// timestamps (seconds), schedules a timer for Deadline, and calls Timeout(now) when it fires.
namespace MechForAll;

public enum Gesture { Click, Double, Hold }

/// Either "this gesture happened" or "it was a plain click nobody bound: give the app its click back".
public readonly record struct GestureOutput(Gesture? Fired)
{
    public static GestureOutput Fire(Gesture g) => new(g);
    public static readonly GestureOutput Replay = new((Gesture?)null);
    public bool IsReplay => Fired is null;
}

public static class GestureTiming
{
    public const double HOLD_SECONDS = 0.45;
    public const double MOUSE_DOUBLE_SECONDS = 0.28;
    public const double MOUSE_DOUBLE_MIN = 0.2, MOUSE_DOUBLE_MAX = 0.35;
    public const double DRAG_CANCEL_PX = 6.0;
    public const double KEY_DOUBLE_SECONDS = 0.30;
    public const double KEY_TAP_MAX_SECONDS = 0.30;

    public static bool IsDrag(double x0, double y0, double x1, double y1) => Math.Sqrt((x1 - x0) * (x1 - x0) + (y1 - y0) * (y1 - y0)) > DRAG_CANCEL_PX;
}

/// One swallowed mouse button. Unbound gestures fall back to Replay (the original click is re-posted).
public sealed class MouseGestureDetector(IReadOnlySet<Gesture> bound, double doubleWindow = GestureTiming.MOUSE_DOUBLE_SECONDS)
{
    enum Phase { Idle, Down, Waiting, ConsumeUp }
    Phase phase = Phase.Idle;
    double at; // Down: press time; Waiting: release time

    public double DoubleWindow { get; } = Math.Clamp(doubleWindow, GestureTiming.MOUSE_DOUBLE_MIN, GestureTiming.MOUSE_DOUBLE_MAX);

    /// Pressed and nothing decided yet: a drag now means "the user wanted the real button".
    public bool IsUndecided => phase == Phase.Down;

    public void Cancel() => phase = Phase.Idle;

    public double? Deadline => phase switch
    {
        Phase.Down when bound.Contains(Gesture.Hold) => at + GestureTiming.HOLD_SECONDS,
        Phase.Waiting => at + DoubleWindow,
        _ => null,
    };

    public GestureOutput[] Down(double now)
    {
        if (phase == Phase.Waiting) { phase = Phase.ConsumeUp; return [GestureOutput.Fire(Gesture.Double)]; } // second press of a double
        phase = Phase.Down;
        at = now;
        return [];
    }

    public GestureOutput[] Up(double now)
    {
        if (phase != Phase.Down) { phase = Phase.Idle; return []; }
        if (bound.Contains(Gesture.Double)) { phase = Phase.Waiting; at = now; return []; }
        phase = Phase.Idle;
        return [SingleClick];
    }

    public GestureOutput[] Timeout(double now)
    {
        if (phase == Phase.Down && bound.Contains(Gesture.Hold) && now - at >= GestureTiming.HOLD_SECONDS)
        {
            phase = Phase.ConsumeUp;
            return [GestureOutput.Fire(Gesture.Hold)];
        }
        if (phase == Phase.Waiting && now - at >= DoubleWindow) { phase = Phase.Idle; return [SingleClick]; }
        return [];
    }

    GestureOutput SingleClick => bound.Contains(Gesture.Click) ? GestureOutput.Fire(Gesture.Click) : GestureOutput.Replay;
}

/// One modifier key pressed *alone*. Never swallows; any other input cancels.
public sealed class KeyGestureDetector(IReadOnlySet<Gesture> bound)
{
    enum Phase { Idle, Down, Tapped }
    Phase phase = Phase.Idle;
    double at;
    bool second, held;

    public double? Deadline => phase switch
    {
        Phase.Down when !held && bound.Contains(Gesture.Hold) => at + GestureTiming.HOLD_SECONDS,
        Phase.Tapped => at + GestureTiming.KEY_DOUBLE_SECONDS,
        _ => null,
    };

    public GestureOutput[] Down(double now)
    {
        second = phase == Phase.Tapped && now - at <= GestureTiming.KEY_DOUBLE_SECONDS;
        phase = Phase.Down;
        at = now;
        held = false;
        return [];
    }

    public GestureOutput[] Up(double now)
    {
        if (phase != Phase.Down || held || now - at >= GestureTiming.KEY_TAP_MAX_SECONDS) { phase = Phase.Idle; return []; }
        if (second && bound.Contains(Gesture.Double)) { phase = Phase.Idle; return [GestureOutput.Fire(Gesture.Double)]; }
        phase = Phase.Tapped;
        at = now;
        return [];
    }

    public GestureOutput[] Timeout(double now)
    {
        if (phase == Phase.Down && !held && bound.Contains(Gesture.Hold) && now - at >= GestureTiming.HOLD_SECONDS)
        {
            held = true;
            return [GestureOutput.Fire(Gesture.Hold)];
        }
        if (phase == Phase.Tapped && now - at > GestureTiming.KEY_DOUBLE_SECONDS) phase = Phase.Idle;
        return [];
    }

    public void Cancel() => phase = Phase.Idle;
}
