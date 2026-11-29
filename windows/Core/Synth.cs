// Procedural keyboard + mouse sounds, a straight port of macos/Synth.swift so both apps sound the same.
// A sound = a few filtered-noise bursts (click / body / plate) + a few decaying tones (case ring).
// Key codes are macOS key codes everywhere in the core; the Windows hook translates at the edge (KeyMap.cs).
namespace MechForAll;

public enum Wave { Sine, Square, Triangle }
public enum KeyClass { Normal, Big, Space, Enter }
public enum MouseButton { Left, Right, Middle, Back, Forward }

public record NoiseLayer(double Freq, double Q, double Decay, double Level, double Delay = 0);
public record Tone(double Freq, double Decay, double Level, double Sweep = 1, Wave Wave = Wave.Sine);

public record Recipe(string Id, string Name, string Family, NoiseLayer[] Layers, Tone[] Tones, double UpLevel, double UpPitch,
                     double Lowpass, double PitchSpread = 0.06, double[]? Scale = null, Tone[]? EnterBell = null, bool UpLayersOnly = false);

/// A mouse sound: a button click (down or up) or one wheel notch.
public readonly record struct MouseSound(MouseButton Button, bool IsDown, bool IsScroll)
{
    public static MouseSound Click(MouseButton b, bool isDown) => new(b, isDown, false);
    public static readonly MouseSound Scroll = new(MouseButton.Left, false, true);
}

public static class Synth
{
    public const int SAMPLE_RATE = 44_100;
    public const int VARIANTS_PER_CLASS = 8;
    public const int MOUSE_VARIANTS = 3;
    public const float OUTPUT_PEAK = 0.6f; // headroom so overlapping keys don't clip
    const double ATTACK_SECONDS = 0.0004, FADE_OUT_SECONDS = 0.004, MAX_SECONDS = 1.2, SWEEP_SECONDS = 0.03;

    public static KeyClass KeyClassFor(int keyCode) => keyCode switch
    {
        49 => KeyClass.Space,
        36 or 76 => KeyClass.Enter,
        51 or 117 or 48 or 56 or 60 or 57 => KeyClass.Big, // delete, fwd-delete, tab, shifts, caps
        _ => KeyClass.Normal,
    };

    /// Each physical key keeps the same "voice", like a real board, but neighbours differ.
    public static int Variant(int keyCode) => (int)((unchecked((uint)keyCode * 2_654_435_761u) >> 16) % VARIANTS_PER_CLASS);

    static readonly Dictionary<KeyClass, double> CLASS_PITCH = new() { [KeyClass.Normal] = 1, [KeyClass.Big] = 0.85, [KeyClass.Space] = 0.7, [KeyClass.Enter] = 0.85 };
    static readonly Dictionary<KeyClass, double> CLASS_DECAY = new() { [KeyClass.Normal] = 1, [KeyClass.Big] = 1.3, [KeyClass.Space] = 1.6, [KeyClass.Enter] = 1.3 };
    static readonly Dictionary<KeyClass, double> CLASS_RATTLE = new() { [KeyClass.Big] = 0.009, [KeyClass.Space] = 0.014, [KeyClass.Enter] = 0.009 };

    public static float[] Key(Recipe r, KeyClass cls, bool isDown, int v)
    {
        double spread = (double)v / (VARIANTS_PER_CLASS - 1) * 2 - 1;
        double basePitch = r.Scale is { } s ? s[v % s.Length] : 1 + r.PitchSpread * spread;
        ulong seed = unchecked((ulong)(v + 1) * 0x9E37_79B9_7F4A_7C15UL) ^ (ulong)(int)cls;
        return Render(r, basePitch * CLASS_PITCH[cls] * (isDown ? 1 : r.UpPitch), CLASS_DECAY[cls] * (isDown ? 1 : 0.6),
                      isDown ? 1 : r.UpLevel, CLASS_RATTLE.TryGetValue(cls, out var rt) ? rt : null,
                      isDown && cls == KeyClass.Enter ? r.EnterBell ?? [] : [], isDown || !r.UpLayersOnly, seed);
    }

    static readonly Dictionary<MouseButton, double> BUTTON_PITCH = new()
    { [MouseButton.Left] = 1, [MouseButton.Right] = 0.9, [MouseButton.Middle] = 0.8, [MouseButton.Back] = 0.85, [MouseButton.Forward] = 0.85 };
    const double SCROLL_PITCH = 1.5, SCROLL_DECAY = 0.35, SCROLL_LEVEL = 0.35;

    public static float[] Mouse(Recipe r, MouseSound s, int v)
    {
        double jitter = 1 + 0.02 * (v - MOUSE_VARIANTS / 2);
        ulong seed = unchecked((ulong)(v + 101) * 0xBF58_476D_1CE4_E5B9UL);
        if (s.IsScroll) return Render(r, jitter * SCROLL_PITCH, SCROLL_DECAY, SCROLL_LEVEL, null, [], true, seed);
        return Render(r, jitter * BUTTON_PITCH[s.Button] * (s.IsDown ? 1 : r.UpPitch), s.IsDown ? 1 : 0.6,
                      s.IsDown ? 1 : r.UpLevel, null, [], true, seed);
    }

    // ---------- DSP building blocks ----------

    struct Rng
    {
        public ulong State;
        public double Noise() // xorshift64, [-1, 1)
        {
            State ^= State << 13; State ^= State >> 7; State ^= State << 17;
            return (double)(State >> 11) / (1UL << 53) * 2 - 1;
        }
    }

    struct Bandpass // RBJ cookbook, 0 dB peak gain
    {
        readonly double b0, b2, a1, a2;
        double x1, x2, y1, y2;
        public Bandpass(double freq, double q)
        {
            double w = 2 * Math.PI * Math.Min(freq, SAMPLE_RATE * 0.45) / SAMPLE_RATE;
            double alpha = Math.Sin(w) / (2 * q), a0 = 1 + alpha;
            b0 = alpha / a0; b2 = -alpha / a0; a1 = -2 * Math.Cos(w) / a0; a2 = (1 - alpha) / a0;
            x1 = x2 = y1 = y2 = 0;
        }
        public double Run(double x)
        {
            double y = b0 * x + b2 * x2 - a1 * y1 - a2 * y2;
            x2 = x1; x1 = x; y2 = y1; y1 = y;
            return y;
        }
    }

    static double Envelope(double t, double decay) => t < 0 ? 0 : Math.Min(t / ATTACK_SECONDS, 1) * Math.Exp(-t / decay);

    static double[] Normalized(double[] s, double peak)
    {
        double max = 0;
        foreach (var x in s) max = Math.Max(max, Math.Abs(x));
        return max > 0 ? s.Select(x => x / max * peak).ToArray() : s;
    }

    static double Oscillator(double phase, Wave w) => w switch
    {
        Wave.Square => Math.Sin(phase) >= 0 ? 1 : -1,
        Wave.Triangle => 2 / Math.PI * Math.Asin(Math.Sin(phase)),
        _ => Math.Sin(phase),
    };

    static double[] RenderNoise(NoiseLayer l, double pitch, double decayScale, int count, ref Rng rng)
    {
        var filter = new Bandpass(l.Freq * pitch, l.Q);
        double decay = l.Decay * decayScale;
        var raw = new double[count];
        for (int i = 0; i < count; i++) raw[i] = filter.Run(rng.Noise() * Envelope((double)i / SAMPLE_RATE - l.Delay, decay));
        return Normalized(raw, l.Level); // per-layer peak so `level` means the same at any Q
    }

    static double[] RenderTone(Tone tone, double pitch, double decayScale, int count)
    {
        double phase = 0, decay = tone.Decay * decayScale;
        var out_ = new double[count];
        for (int i = 0; i < count; i++)
        {
            double t = (double)i / SAMPLE_RATE;
            double freq = tone.Freq * pitch * (1 + (tone.Sweep - 1) * Math.Min(t / SWEEP_SECONDS, 1));
            phase += 2 * Math.PI * freq / SAMPLE_RATE;
            out_[i] = Oscillator(phase, tone.Wave) * Envelope(t, decay) * tone.Level;
        }
        return out_;
    }

    static float[] Render(Recipe r, double pitch, double decayScale, double level, double? rattle, Tone[] bell, bool withTones, ulong seed)
    {
        var layers = r.Layers.ToList();
        if (rattle is { } rd && r.Layers.Length > 0)
        {
            var f = r.Layers[0];
            layers.Add(new NoiseLayer(f.Freq, f.Q, f.Decay, f.Level * 0.35, rd));
        }
        var tones = withTones ? r.Tones : [];
        double longest = layers.Select(l => l.Delay + l.Decay * decayScale).Concat(tones.Select(t => t.Decay * decayScale))
                               .Concat(bell.Select(t => t.Decay)).DefaultIfEmpty(0.05).Max();
        int count = (int)(Math.Min(longest * 7 + 0.01, MAX_SECONDS) * SAMPLE_RATE);

        var rng = new Rng { State = seed | 1 };
        var mix = new double[count];
        foreach (var l in layers) Add(mix, RenderNoise(l, pitch, decayScale, count, ref rng));
        foreach (var t in tones) Add(mix, RenderTone(t, pitch, decayScale, count));
        foreach (var t in bell) Add(mix, RenderTone(t, 1, 1, count)); // bell stays in tune

        int fadeStart = count - (int)(FADE_OUT_SECONDS * SAMPLE_RATE);
        var shaped = Lowpassed(mix, r.Lowpass);
        for (int i = fadeStart; i < count; i++) shaped[i] *= (double)(count - i) / (count - fadeStart);
        return Normalized(shaped, OUTPUT_PEAK * level).Select(x => (float)x).ToArray();
    }

    static void Add(double[] into, double[] x) { for (int i = 0; i < into.Length; i++) into[i] += x[i]; }

    static double[] Lowpassed(double[] s, double cutoff)
    {
        double a = 1 - Math.Exp(-2 * Math.PI * cutoff / SAMPLE_RATE), y = 0;
        var out_ = new double[s.Length];
        for (int i = 0; i < s.Length; i++) { y += a * (s[i] - y); out_[i] = y; }
        return out_;
    }

    // ---------- Moments jingle ----------

    static readonly (double At, double Freq, double Decay)[] JINGLE_NOTES = [(0, 1046.5, 0.09), (0.07, 1318.5, 0.09), (0.14, 1568, 0.1), (0.21, 2093, 0.32)];
    const double JINGLE_SECONDS = 0.75;

    /// A tiny "ta-da!" for moments without their own sound: C–E–G–C arpeggio, triangle wave + sparkle octave.
    public static float[] Jingle()
    {
        int count = (int)(JINGLE_SECONDS * SAMPLE_RATE);
        var mix = new double[count];
        foreach (var n in JINGLE_NOTES)
        {
            int offset = (int)(n.At * SAMPLE_RATE);
            var body = RenderTone(new Tone(n.Freq, n.Decay, 1, 1, Wave.Triangle), 1, 1, count - offset);
            var sparkle = RenderTone(new Tone(n.Freq * 2, n.Decay * 0.5, 0.25), 1, 1, count - offset);
            for (int i = 0; i < count - offset; i++) mix[offset + i] += body[i] + sparkle[i];
        }
        return Normalized(mix, OUTPUT_PEAK * 0.9).Select(x => (float)x).ToArray();
    }
}
