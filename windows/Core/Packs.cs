// Custom sound packs, pure half (port of macos/Packs.swift): a folder of recordings (or a Mechvibes pack)
// copied into %APPDATA%\MechForAll\packs\<slug>\ with a pack.json describing which file plays when.
// pack.json is the same format on macOS and Windows, so a pack folder can be copied between them.
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MechForAll;

public sealed record PackSlice(
    [property: JsonPropertyName("file")] string File,
    [property: JsonPropertyName("start")] double? Start = null,      // seconds, Mechvibes sprite sheets only
    [property: JsonPropertyName("duration")] double? Duration = null);

public sealed record PackManifest
{
    [JsonPropertyName("name")] public required string Name { get; init; }
    [JsonPropertyName("device")] public required string Device { get; init; } // keyboard | mouse
    [JsonPropertyName("press")] public List<PackSlice> Press { get; init; } = [];
    [JsonPropertyName("release")] public List<PackSlice> Release { get; init; } = [];
    [JsonPropertyName("keyed")] public Dictionary<string, PackSlice> Keyed { get; init; } = []; // macOS key code → slice
    [JsonPropertyName("mouse")] public Dictionary<string, List<PackSlice>> Mouse { get; init; } = []; // left | right | middle | scroll

    [JsonIgnore] public bool IsEmpty => Press.Count == 0 && Release.Count == 0 && Keyed.Count == 0 && Mouse.Values.All(l => l.Count == 0);
    [JsonIgnore] public HashSet<string> Files => Press.Concat(Release).Concat(Keyed.Values).Concat(Mouse.Values.SelectMany(l => l)).Select(s => s.File).ToHashSet();
}

public sealed class PackException(string message) : Exception(message)
{
    public static PackException Ogg() => new("Ogg files don't play here yet. Convert them to .wav first (e.g. in Audacity), then import again.");
    public static PackException NoAudio() => new("No sounds found. Pick .wav, .mp3, .m4a, .aif or .flac files, or a folder of them.");
    public static PackException TooBig() => new($"That's a lot! Keep it under {Packs.MAX_FILES_IN_PACK} files of 20 MB each.");
    public static PackException Missing(string f) => new($"config.json mentions “{f}”, but it isn't in the folder.");
    public static PackException Undecodable(string f) => new($"Couldn't read “{f}”. Is it a real audio file?");
    public static PackException BadConfig() => new("config.json doesn't look like a Mechvibes pack.");
}

public static class Packs
{
    public static readonly HashSet<string> AUDIO_EXTENSIONS = ["wav", "mp3", "m4a", "aif", "aiff", "flac", "wma", "aac"];
    public const string CUSTOM_PREFIX = "custom.";
    public const double MAX_SOUND_SECONDS = 1.5;
    public const int MAX_FILES_IN_PACK = 400;
    public const long MAX_BYTES_PER_FILE = 20 * 1024 * 1024;
    public const double MAX_SOURCE_SECONDS = 300; // a sprite sheet, not an album
    const float SILENCE = 0.003_16f;              // −50 dB
    const double PRE_ROLL_SECONDS = 0.002, FADE_SECONDS = 0.004;
    const int MAX_NAME_LENGTH = 40;
    /// Mechvibes speaks libuiohook scan codes; these are the keys that sound different on a real board.
    static readonly Dictionary<string, int> UIOHOOK_TO_MAC = new() { ["57"] = 49, ["28"] = 36, ["14"] = 51, ["42"] = 56, ["54"] = 60, ["15"] = 48, ["58"] = 57 };

    /// Plain files: the name says what it is (space.wav, enter.wav, key-up-3.wav, left.wav, scroll.wav…).
    public static PackManifest FromFiles(string name, string device, IEnumerable<string> files)
    {
        var m = new PackManifest { Name = name, Device = device };
        foreach (var file in files.Order(StringComparer.Ordinal))
        {
            var b = Path.GetFileNameWithoutExtension(file).ToLowerInvariant();
            var words = b.Split(b.Where(c => !char.IsLetterOrDigit(c)).Distinct().ToArray(), StringSplitOptions.RemoveEmptyEntries).ToHashSet();
            bool Has(string w) => w.Length >= 4 ? b.Contains(w) : words.Contains(w); // "up" must be a word, not "pop"
            var slice = new PackSlice(file);
            if (Has("up") || Has("release")) { m.Release.Add(slice); continue; }
            if (device == "mouse")
            {
                var role = new[] { "left", "right", "middle", "scroll" }.FirstOrDefault(Has) ?? (Has("wheel") ? "scroll" : null);
                if (role is null) m.Press.Add(slice);
                else { if (!m.Mouse.TryGetValue(role, out var l)) m.Mouse[role] = l = []; l.Add(slice); }
            }
            else if (Has("backspace") || Has("delete")) m.Keyed["51"] = slice; // before "space": backSPACE
            else if (Has("space")) m.Keyed["49"] = slice;
            else if (Has("enter") || Has("return")) m.Keyed["36"] = slice;
            else m.Press.Add(slice);
        }
        return m;
    }

    /// Mechvibes config.json: "single" = one sprite file + [startMs, durationMs] per key, "multi" = a file per key.
    public static PackManifest? FromMechvibes(JsonElement json, string device, string fallbackName)
    {
        if (json.ValueKind != JsonValueKind.Object || !json.TryGetProperty("defines", out var defines)
            || defines.ValueKind != JsonValueKind.Object || !defines.EnumerateObject().Any()) return null;
        var name = Json.Str(json, "name") is { } n ? CleanName(n) : fallbackName;
        var m = new PackManifest { Name = name.Length == 0 ? fallbackName : name, Device = device };
        var sprite = Json.Str(json, "sound");
        bool isSingle = (Json.Str(json, "key_define_type") ?? "single") == "single";
        foreach (var p in defines.EnumerateObject().OrderBy(p => int.TryParse(p.Name, out var i) ? i : 0))
        {
            PackSlice slice;
            if (isSingle)
            {
                var t = p.Value.ValueKind == JsonValueKind.Array
                    ? p.Value.EnumerateArray().Where(x => x.ValueKind == JsonValueKind.Number).Select(x => x.GetDouble()).ToArray() : [];
                if (sprite is null || t.Length < 2 || t[0] < 0 || t[1] <= 0) continue;
                slice = new PackSlice(sprite, t[0] / 1000, t[1] / 1000);
            }
            else
            {
                if (p.Value.ValueKind != JsonValueKind.String || p.Value.GetString() is not { Length: > 0 } file) continue;
                slice = new PackSlice(file.Split('/', '\\').Last());
            }
            if (UIOHOOK_TO_MAC.TryGetValue(p.Name, out var mac)) m.Keyed[mac.ToString()] = slice;
            m.Press.Add(slice); // every define joins the pool the other keys hash into
        }
        return m.IsEmpty ? null : m;
    }

    static PackSlice? Pick(IReadOnlyList<PackSlice> list, int seed) =>
        list.Count == 0 ? null : list[(int)((unchecked((uint)seed * 2_654_435_761u) >> 7) % (uint)list.Count)];

    public static PackSlice? SliceFor(PackManifest m, int keyCode, bool isDown)
    {
        if (!isDown) return Pick(m.Release, keyCode);
        if (m.Keyed.TryGetValue(keyCode.ToString(), out var s) || (keyCode == 76 && m.Keyed.TryGetValue("36", out s))) return s; // keypad enter = return
        return Pick(m.Press.Count == 0 ? m.Keyed.Keys.Order(StringComparer.Ordinal).Select(k => m.Keyed[k]).ToList() : m.Press, keyCode);
    }

    public static PackSlice? SliceFor(PackManifest m, MouseSound s, int v)
    {
        List<PackSlice> Role(string r) => m.Mouse.GetValueOrDefault(r) ?? [];
        if (s.IsScroll) return Pick(Role("scroll"), v);
        if (!s.IsDown) return Pick(m.Release, v);
        var role = s.Button is MouseButton.Back or MouseButton.Forward ? "middle" : s.Button.ToString().ToLowerInvariant();
        return Pick(Role(role), v) ?? Pick(Role("left"), v) ?? Pick(m.Press, v);
    }

    /// Trim leading silence, cap length, soft tail, match the built-in voices' loudness.
    public static float[] Conditioned(float[] s, double maxSeconds = MAX_SOUND_SECONDS)
    {
        int first = Array.FindIndex(s, x => Math.Abs(x) > SILENCE);
        if (first < 0) return [];
        int start = Math.Max(first - (int)(PRE_ROLL_SECONDS * Synth.SAMPLE_RATE), 0);
        var out_ = s[start..Math.Min(s.Length, start + (int)(maxSeconds * Synth.SAMPLE_RATE))];
        int fade = Math.Min((int)(FADE_SECONDS * Synth.SAMPLE_RATE), out_.Length);
        for (int i = 0; i < fade; i++) out_[out_.Length - 1 - i] *= (float)i / fade;
        float peak = out_.Select(Math.Abs).DefaultIfEmpty(0).Max();
        return peak > 0 ? out_.Select(x => x / peak * Synth.OUTPUT_PEAK).ToArray() : out_;
    }

    public static string CleanName(string s) { var t = s.Trim(); return t.Length > MAX_NAME_LENGTH ? t[..MAX_NAME_LENGTH] : t; }

    public static string Slugify(string s)
    {
        var mapped = new string(s.ToLowerInvariant().Select(c => char.IsAsciiLetterOrDigit(c) ? c : '-').ToArray());
        var slug = string.Join('-', mapped.Split('-', StringSplitOptions.RemoveEmptyEntries));
        return slug.Length == 0 ? "pack" : slug.Length > MAX_NAME_LENGTH ? slug[..MAX_NAME_LENGTH] : slug;
    }

    public static bool IsValidSlug(string s) =>
        s.Length > 0 && s.Length <= MAX_NAME_LENGTH + 4 && s.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-');

    /// A file name from pack.json may only point inside its own pack folder.
    public static bool IsSafeFileName(string f) =>
        f.Length is > 0 and <= 255 && !f.Contains('/') && !f.Contains('\\') && !f.Contains(':') && !f.StartsWith('.');
}
