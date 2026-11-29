// Plays short mono buffers through a pool of voices, mixed to stereo with pan + pitch wobble,
// then a small-room reverb, out through WASAPI shared mode with a short buffer (same design as macOS).
// The stream opens on demand and closes after a minute of silence, so a dead or missing device heals itself.
using System.Collections.Concurrent;
using NAudio.CoreAudioApi;
using NAudio.CoreAudioApi.Interfaces;
using NAudio.Wave;
using NAudio.Wave.SampleProviders;

namespace MechForAll;

sealed class SoundEngine : IDisposable
{
    const int VOICE_POOL_SIZE = 24;     // simultaneous sounds before the oldest gets cut
    const float VELOCITY_MIN = 0.85f;   // random 85–100 % per hit, like real fingers
    const float MAX_ROOM_WET = 0.3f;
    const int RETRY_MS = 2000;          // a device that keeps failing must not spin us in a reopen loop
    /// An open WASAPI stream counts as "audio in use" and blocks idle sleep, so after this long without a
    /// sound the stream is closed; the next sound reopens it before mixing (same as macOS).
    const int AUDIO_IDLE_MS = 60_000;
    const int IDLE_CHECK_MS = 10_000;
    /// Tried in order. Event-driven shared mode is the low-latency path; some USB, Bluetooth and older Realtek
    /// drivers reject it or never signal the event, so a polled stream with a longer buffer is the fallback.
    static readonly (bool EventSync, int LatencyMs)[] OUTPUT_MODES = [(true, 20), (false, 40), (false, 100)];

    readonly Mixer mixer = new(VOICE_POOL_SIZE);
    readonly ConcurrentDictionary<string, float[]> cache = new(); // filled on the UI thread and by background Warm()
    readonly MMDeviceEnumerator devices = new();
    readonly DeviceWatcher watcher;
    readonly SynchronizationContext ui;
    WasapiOut? output;
    long lastOpenAttempt = long.MinValue / 2;
    long lastSoundAt = Environment.TickCount64;
    readonly System.Windows.Forms.Timer idle = new() { Interval = IDLE_CHECK_MS };
    readonly System.Windows.Forms.Timer retry = new() { Interval = RETRY_MS };
    bool disposed;

    /// Set when the speakers can't be opened (null = playing fine). Shown in the UI so silence is never a mystery.
    public string? Problem { get; private set; }
    /// Fired on the UI thread whenever Problem changes.
    public Action? OnProblemChanged;

    public SoundEngine()
    {
        // Open/close must run on the UI thread (same thread as Play); a pool-thread fallback would race.
        ui = SynchronizationContext.Current ?? throw new InvalidOperationException("SoundEngine must be created on the UI thread");
        watcher = new DeviceWatcher(() => ui.Post(_ => Reopen(), null));
        devices.RegisterEndpointNotificationCallback(watcher);
        idle.Tick += (_, _) => CloseIfIdle();
        retry.Tick += (_, _) => { retry.Stop(); EnsureOutput(); };
        EnsureOutput();
        idle.Start();
    }

    void CloseIfIdle()
    {
        if (output is null || Environment.TickCount64 - lastSoundAt < AUDIO_IDLE_MS) return;
        Close(); // releases the audio client: Windows can sleep again. Buffers stay cached.
    }

    /// Called before every sound so the first click after idle, or after a device hiccup, still plays.
    void Wake()
    {
        lastSoundAt = Environment.TickCount64;
        EnsureOutput();
    }

    /// 0…1, how much desk/room you hear around the switch.
    public double Room { set => mixer.Wet = (float)Math.Clamp(value, 0, 1) * MAX_ROOM_WET; }

    /// Headphones plugged, default device switched or the device vanished: reopen on the current default.
    void Reopen()
    {
        Close();
        lastOpenAttempt = long.MinValue / 2; // a device change is worth an immediate try
        EnsureOutput();
    }

    void EnsureOutput()
    {
        if (disposed || output is { PlaybackState: PlaybackState.Playing }) return;
        Close(); // stopped by an error, or never opened
        long now = Environment.TickCount64;
        if (now - lastOpenAttempt < RETRY_MS) { retry.Start(); return; }
        lastOpenAttempt = now;
        output = Open();
    }

    WasapiOut? Open()
    {
        string device;
        try
        {
            using var d = devices.GetDefaultAudioEndpoint(DataFlow.Render, Role.Console);
            using var client = d.AudioClient;
            device = $"{d.FriendlyName} ({client.MixFormat})";
        }
        catch (Exception e) // no output device at all; the device watcher calls us again when one appears
        {
            Log.Warn("no speakers or headphones found: " + e.Message);
            SetProblem("no speakers or headphones found");
            return null;
        }
        foreach (var (eventSync, latency) in OUTPUT_MODES)
        {
            WasapiOut? o = null;
            try
            {
                o = new WasapiOut(AudioClientShareMode.Shared, eventSync, latency);
                o.Init(mixer);
                o.PlaybackStopped += OnStopped;
                o.Play();
                Log.Info($"audio: {device}, {(eventSync ? "event" : "polled")} {latency} ms");
                SetProblem(null);
                return o;
            }
            catch (Exception e)
            {
                Log.Warn($"audio: {device} refused {(eventSync ? "event" : "polled")} {latency} ms: {e.Message}");
                if (o is not null) { o.PlaybackStopped -= OnStopped; o.Dispose(); }
            }
        }
        SetProblem("your speakers are busy or blocked · retrying");
        retry.Start();
        return null;
    }

    void Close()
    {
        if (output is not { } o) return;
        output = null;
        o.PlaybackStopped -= OnStopped;
        try { o.Dispose(); }
        catch (Exception e) { Log.Warn("audio close: " + e.Message); }
    }

    void SetProblem(string? problem)
    {
        if (problem == Problem) return;
        Problem = problem;
        OnProblemChanged?.Invoke();
    }

    void OnStopped(object? sender, StoppedEventArgs e)
    {
        if (e.Exception is not null) Log.Warn("audio stopped: " + e.Exception.Message);
        if (!disposed) ui.Post(_ => { if (ReferenceEquals(sender, output)) EnsureOutput(); }, null);
    }

    /// Render sounds ahead of time on a worker thread, so the first press of each key never pays for synthesis.
    public void Warm(IEnumerable<(string Key, Func<float[]> Render)> sounds)
    {
        var todo = sounds.Where(s => !cache.ContainsKey(s.Key)).ToArray();
        if (todo.Length == 0) return;
        Task.Run(() =>
        {
            foreach (var (key, render) in todo)
            {
                try { cache.TryAdd(key, render()); }
                catch (Exception e) { Log.Warn($"warm {key}: {e.Message}"); }
            }
        });
    }

    /// `key` identifies the sound; `render` only runs on a cache miss. `pan` is −1 (left) … 1 (right).
    public void Play(string key, float volume, float wobble, float pan, Func<float[]> render)
    {
        var samples = Buffer(key, render);
        if (samples.Length == 0) return;
        Wake();
        float velocity = VELOCITY_MIN + Random.Shared.NextSingle() * (1 - VELOCITY_MIN);
        float rate = wobble > 0 ? 1 + (Random.Shared.NextSingle() * 2 - 1) * wobble : 1;
        mixer.Start(samples, volume * velocity, Math.Clamp(pan, -1, 1), rate);
    }

    /// Longer one-shot sounds (meme deck) on a dedicated voice; a new one replaces the previous.
    public void PlaySolo(string key, float volume, Func<float[]> render)
    {
        var samples = Buffer(key, render);
        if (samples.Length == 0) return;
        Wake();
        mixer.StartSolo(samples, volume);
    }

    /// Forget cached buffers whose key starts with `prefix` (a removed pack, a replaced moment sound).
    public void Forget(string prefix)
    {
        foreach (var k in cache.Keys.Where(k => k.StartsWith(prefix, StringComparison.Ordinal)).ToArray()) cache.TryRemove(k, out _);
    }

    /// Drop every cached buffer whose key matches (voices that are no longer selected: bounded memory).
    public void Forget(Func<string, bool> drop)
    {
        foreach (var k in cache.Keys.Where(drop).ToArray()) cache.TryRemove(k, out _);
    }

    float[] Buffer(string key, Func<float[]> render)
    {
        return cache.GetOrAdd(key, _ => render());
    }

    public void Dispose()
    {
        disposed = true;
        idle.Dispose();
        retry.Dispose();
        devices.UnregisterEndpointNotificationCallback(watcher);
        Close();
        devices.Dispose();
    }

    sealed class DeviceWatcher(Action onDefaultChanged) : IMMNotificationClient
    {
        public void OnDefaultDeviceChanged(DataFlow flow, Role role, string defaultDeviceId)
        {
            if (flow == DataFlow.Render && role == Role.Console) onDefaultChanged(); // WasapiOut opens the Console default
        }
        public void OnDeviceStateChanged(string deviceId, DeviceState newState) { if (newState == DeviceState.Active) onDefaultChanged(); }
        public void OnDeviceAdded(string pwstrDeviceId) { }
        public void OnDeviceRemoved(string deviceId) { }
        public void OnPropertyValueChanged(string pwstrDeviceId, PropertyKey key) { }
    }
}

/// The audio thread's side: voices → stereo mix → reverb. Start* is called from the UI thread.
sealed class Mixer(int voiceCount) : ISampleProvider
{
    sealed class Voice { public float[] Data = []; public double Pos; public double Rate = 1; public float L, R; public bool Live; }

    readonly Voice[] voices = Enumerable.Range(0, voiceCount).Select(_ => new Voice()).ToArray();
    readonly Voice solo = new();
    readonly Reverb reverb = new();
    readonly object gate = new();
    int next;

    public WaveFormat WaveFormat { get; } = WaveFormat.CreateIeeeFloatWaveFormat(Synth.SAMPLE_RATE, 2);
    public float Wet { get; set; } = 0.25f * 0.3f;

    public void Start(float[] data, float volume, float pan, float rate)
    {
        lock (gate)
        {
            var v = voices[next];
            next = (next + 1) % voices.Length;
            Set(v, data, volume, pan, rate);
        }
    }

    public void StartSolo(float[] data, float volume) { lock (gate) Set(solo, data, volume, 0, 1); }

    static void Set(Voice v, float[] data, float volume, float pan, float rate)
    {
        v.Data = data; v.Pos = 0; v.Rate = rate; v.Live = true;
        v.L = volume * Math.Min(1, 1 - pan); // centre = full in both ears, like a mono source panned on macOS
        v.R = volume * Math.Min(1, 1 + pan);
    }

    public int Read(float[] buffer, int offset, int count)
    {
        Array.Clear(buffer, offset, count);
        lock (gate)
        {
            foreach (var v in voices) Mix(v, buffer, offset, count);
            Mix(solo, buffer, offset, count);
        }
        reverb.Process(buffer, offset, count, Wet);
        return count; // always a full buffer: silence keeps the device open and the next click fast
    }

    static void Mix(Voice v, float[] buffer, int offset, int count)
    {
        if (!v.Live) return;
        var d = v.Data;
        for (int i = offset; i < offset + count; i += 2)
        {
            int p = (int)v.Pos;
            if (p + 1 >= d.Length) { v.Live = false; return; }
            float frac = (float)(v.Pos - p), s = d[p] + (d[p + 1] - d[p]) * frac; // linear interpolation = varispeed
            buffer[i] += s * v.L;
            buffer[i + 1] += s * v.R;
            v.Pos += v.Rate;
        }
    }
}

/// A small Freeverb-style room: 4 damped combs + 2 allpasses per side. Enough to put the keyboard on a desk.
sealed class Reverb
{
    const float FEEDBACK = 0.78f, DAMP = 0.3f, ALLPASS_GAIN = 0.5f, INPUT_GAIN = 0.12f;
    static readonly int[] COMBS = [1116, 1188, 1277, 1356];
    static readonly int[] ALLPASSES = [556, 441];
    const int STEREO_SPREAD = 23;

    readonly Line[] combsL = COMBS.Select(n => new Line(n / 2)).ToArray(), combsR = COMBS.Select(n => new Line((n + STEREO_SPREAD) / 2)).ToArray();
    readonly Line[] apL = ALLPASSES.Select(n => new Line(n / 2)).ToArray(), apR = ALLPASSES.Select(n => new Line((n + STEREO_SPREAD) / 2)).ToArray();

    sealed class Line(int length) { public readonly float[] Buf = new float[length]; public int I; public float Store; }

    public void Process(float[] buffer, int offset, int count, float wet)
    {
        if (wet <= 0) return;
        for (int i = offset; i < offset + count; i += 2)
        {
            float input = (buffer[i] + buffer[i + 1]) * INPUT_GAIN;
            buffer[i] = buffer[i] * (1 - wet) + Tail(input, combsL, apL) * wet;
            buffer[i + 1] = buffer[i + 1] * (1 - wet) + Tail(input, combsR, apR) * wet;
        }
    }

    static float Tail(float input, Line[] combs, Line[] allpasses)
    {
        float out_ = 0;
        foreach (var c in combs)
        {
            float y = c.Buf[c.I];
            c.Store = y * (1 - DAMP) + c.Store * DAMP;
            c.Buf[c.I] = input + c.Store * FEEDBACK;
            c.I = (c.I + 1) % c.Buf.Length;
            out_ += y;
        }
        foreach (var a in allpasses)
        {
            float b = a.Buf[a.I];
            a.Buf[a.I] = out_ + b * ALLPASS_GAIN;
            a.I = (a.I + 1) % a.Buf.Length;
            out_ = b - out_;
        }
        return out_;
    }
}

static class AudioDecode
{
    /// Any Media Foundation-readable file (wav, mp3, m4a, aac, wma, flac) or AIFF → 44.1 kHz mono float. null = unreadable.
    public static float[]? Decode(string path)
    {
        try
        {
            var ext = Path.GetExtension(path).ToLowerInvariant();
            using WaveStream reader = ext is ".aif" or ".aiff" ? new AiffFileReader(path) : new MediaFoundationReader(path);
            if (reader.TotalTime.TotalSeconds > Packs.MAX_SOURCE_SECONDS) return null;
            ISampleProvider sp = reader.ToSampleProvider();
            if (sp.WaveFormat.Channels > 1) sp = new DownmixToMono(sp);
            if (sp.WaveFormat.SampleRate != Synth.SAMPLE_RATE) sp = new WdlResamplingSampleProvider(sp, Synth.SAMPLE_RATE);
            var all = new List<float>();
            var chunk = new float[Synth.SAMPLE_RATE];
            int n;
            while ((n = sp.Read(chunk, 0, chunk.Length)) > 0) all.AddRange(chunk.AsSpan(0, n));
            return all.ToArray();
        }
        catch (Exception e)
        {
            Log.Warn($"couldn't read {Path.GetFileName(path)}: {e.Message}");
            return null;
        }
    }

    /// Averages every channel into one; NAudio's built-in StereoToMono only takes exactly two.
    sealed class DownmixToMono(ISampleProvider source) : ISampleProvider
    {
        readonly int channels = source.WaveFormat.Channels;
        float[] scratch = [];
        public WaveFormat WaveFormat { get; } = WaveFormat.CreateIeeeFloatWaveFormat(source.WaveFormat.SampleRate, 1);

        public int Read(float[] buffer, int offset, int count)
        {
            if (scratch.Length < count * channels) scratch = new float[count * channels];
            int read = source.Read(scratch, 0, count * channels) / channels;
            for (int i = 0; i < read; i++)
            {
                float sum = 0;
                for (int c = 0; c < channels; c++) sum += scratch[i * channels + c];
                buffer[offset + i] = sum / channels;
            }
            return read;
        }
    }
}
