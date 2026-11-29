// Moments (port of macos/Moments.swift): a shortcut (Ctrl+C, Ctrl+S…) that also plays a sound and pops a
// meme card. The shortcut itself is never swallowed: copy still copies.
using System.Text.Json;

namespace MechForAll;

public sealed record Moment(string Id, int KeyCode, string[] Modifiers, string Caption, string? SoundPath = null, string? ImagePath = null, bool Enabled = true);

public static class Moments
{
    public const double THROTTLE_SECONDS = 0.4;
    public const int MAX_CAPTION_LENGTH = 60;
    public const double SOUND_SECONDS = 6.0; // memes run longer than a keystroke
    public static readonly HashSet<string> IMAGE_EXTENSIONS = ["png", "jpg", "jpeg", "gif", "bmp", "tiff"]; // ponytail: no webp, GDI+ can't decode it
    public static readonly HashSet<string> MODIFIER_NAMES = ["cmd", "opt", "ctrl", "shift"];
    const int MAX_ID_LENGTH = 64;

    /// On Windows the copy/paste modifier is Ctrl, so the seeds use "ctrl" (macOS seeds use "cmd").
    public static readonly Moment[] DEFAULTS =
    [
        new("default-copy", 8, ["ctrl"], "copied!"),
        new("default-paste", 9, ["ctrl"], "pasted!"),
        new("default-undo", 6, ["ctrl"], "oops, undo"),
        new("default-save", 1, ["ctrl"], "saved ✦"),
    ];

    public static bool IsValidId(string id) =>
        id.Length is > 0 and <= MAX_ID_LENGTH && id.All(c => c is >= 'a' and <= 'z' or >= '0' and <= '9' or '-');

    /// JS boundary. Paths: key absent → keep the existing file, "" (or null) → clear, string → must pass fileOK.
    public static Moment? Validate(JsonElement raw, IReadOnlyList<Moment> existing, Func<string, bool> fileOK)
    {
        if (raw.ValueKind != JsonValueKind.Object) return null;
        if (!Json.TryInt(raw, "keyCode", out int code) || code is < 0 or > 127) return null;
        var mods = Json.Strings(raw, "modifiers");
        if (mods is null || !mods.All(MODIFIER_NAMES.Contains)) return null;
        var caption = (Json.Str(raw, "caption") ?? "").Trim();
        if (caption.Length == 0 || caption.Length > MAX_CAPTION_LENGTH) return null;
        var id = Json.Str(raw, "id") ?? "m-" + Guid.NewGuid().ToString("D");
        if (!IsValidId(id)) return null;
        var old = existing.FirstOrDefault(m => m.Id == id);

        (bool ok, string? path) Path(string key, string? current)
        {
            if (!raw.TryGetProperty(key, out var v)) return (true, current);
            if (v.ValueKind != JsonValueKind.String || v.GetString() is not { Length: > 0 } p) return (true, null);
            return fileOK(p) ? (true, p) : (false, null);
        }
        var (soundOK, sound) = Path("soundPath", old?.SoundPath);
        var (imageOK, image) = Path("imagePath", old?.ImagePath);
        if (!soundOK || !imageOK) return null;
        bool enabled = raw.TryGetProperty("enabled", out var e) && e.ValueKind is JsonValueKind.True or JsonValueKind.False
            ? e.GetBoolean() : old?.Enabled ?? true;
        return new Moment(id, code, mods.Distinct().Order().ToArray(), caption, sound, image, enabled);
    }

    /// Exact modifier match: Ctrl+Shift+C is not Ctrl+C.
    public static IEnumerable<Moment> Matching(IEnumerable<Moment> list, int keyCode, IEnumerable<string> modifiers)
    {
        var mods = modifiers.Order().ToArray();
        return list.Where(m => m.Enabled && m.KeyCode == keyCode && m.Modifiers.Order().SequenceEqual(mods));
    }
}

/// One card per moment per 400 ms, so holding Ctrl+V doesn't bury you in cards.
public sealed class MomentThrottle
{
    readonly Dictionary<string, double> last = [];
    public bool Allow(string id, double now)
    {
        if (last.TryGetValue(id, out var t) && now - t < Moments.THROTTLE_SECONDS) return false;
        last[id] = now;
        return true;
    }
}
