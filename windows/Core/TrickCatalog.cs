// Tricks model + catalog + JS-boundary validation (Windows flavour of macos/TrickActions.swift).
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MechForAll;

public sealed record TrickAction(
    [property: JsonPropertyName("kind")] string Kind,
    [property: JsonPropertyName("keyCode")] int? KeyCode = null,
    [property: JsonPropertyName("modifiers")] string[]? Modifiers = null,
    [property: JsonPropertyName("path")] string? Path = null,
    [property: JsonPropertyName("name")] string? Name = null);

public sealed record Trick(
    [property: JsonPropertyName("trigger")] string Trigger,
    [property: JsonPropertyName("gesture")] Gesture Gesture,
    [property: JsonPropertyName("action")] TrickAction Action);

/// A mouse button (ButtonNumber: 1 right, 2 middle, 3 back, 4 forward) or a modifier key (macOS key code).
public sealed record TrickTrigger(string Id, string Name, Gesture[] Gestures, int? ButtonNumber = null, int? KeyCode = null)
{
    public string Device => ButtonNumber is null ? "key" : "mouse";
}

public static class TrickCatalog
{
    public static readonly TrickTrigger[] TRIGGERS =
    [
        new("mouse.middle", "Middle button", [Gesture.Click, Gesture.Double, Gesture.Hold], ButtonNumber: 2),
        new("mouse.back", "Back button", [Gesture.Click, Gesture.Double, Gesture.Hold], ButtonNumber: 3),
        new("mouse.forward", "Forward button", [Gesture.Click, Gesture.Double, Gesture.Hold], ButtonNumber: 4),
        new("mouse.right", "Right button", [Gesture.Hold], ButtonNumber: 1), // left is never remappable
        new("key.62", "Right Ctrl", [Gesture.Double, Gesture.Hold], KeyCode: 62),
        new("key.61", "Right Alt", [Gesture.Double, Gesture.Hold], KeyCode: 61),
        new("key.60", "Right Shift", [Gesture.Double, Gesture.Hold], KeyCode: 60),
        // ponytail: no Win-key trigger: tapping Win alone opens Start, so it can't double as a trick.
    ];

    public static readonly (string Kind, string Name, string Group)[] ACTIONS =
    [
        ("missionControl", "Task View (Win+Tab)", "windows"), ("showDesktop", "Show Desktop (Win+D)", "windows"),
        ("snapLeft", "Snap Left (Win+←)", "windows"), ("snapRight", "Snap Right (Win+→)", "windows"),
        ("back", "Back (Alt+←)", "navigate"), ("forward", "Forward (Alt+→)", "navigate"),
        ("playPause", "Play / Pause", "media"), ("nextTrack", "Next Track", "media"), ("prevTrack", "Previous Track", "media"),
        ("volumeUp", "Volume Up", "media"), ("volumeDown", "Volume Down", "media"), ("mute", "Mute", "media"),
        ("zoomIn", "Zoom In (Ctrl+)", "view"), ("zoomOut", "Zoom Out (Ctrl−)", "view"), ("zoomReset", "Actual Size (Ctrl+0)", "view"),
        ("copy", "Copy", "edit"), ("paste", "Paste", "edit"), ("undo", "Undo", "edit"), ("screenshot", "Screenshot (Win+Shift+S)", "edit"),
        ("lockScreen", "Lock Screen (Win+L)", "system"), ("toggleSounds", "Toggle MechForAll sounds", "system"),
        ("openApp", "Open App…", "apps"), ("shortcut", "Keyboard Shortcut…", "apps"),
    ];

    public static Gesture? ParseGesture(string? s) => s switch { "click" => Gesture.Click, "double" => Gesture.Double, "hold" => Gesture.Hold, _ => null };
    public static string Name(Gesture g) => g.ToString().ToLowerInvariant();

    public static bool IsKnown(string trigger, Gesture g) => TRIGGERS.Any(t => t.Id == trigger && t.Gestures.Contains(g));

    public static bool IsApp(string path) =>
        path.EndsWith(".exe", StringComparison.OrdinalIgnoreCase) && Path.IsPathFullyQualified(path)
        && !path.StartsWith(@"\\") && !path.StartsWith("//") && File.Exists(path); // no UNC: File.Exists on \\host would leak NTLM

    /// Everything from JS passes through here before it can be saved or run.
    public static Trick? Validate(string? trigger, string? gesture, JsonElement action)
    {
        var t = TRIGGERS.FirstOrDefault(x => x.Id == trigger);
        if (t is null || ParseGesture(gesture) is not { } g || !t.Gestures.Contains(g)) return null;
        var kind = Json.Str(action, "kind");
        if (kind is null || !ACTIONS.Any(a => a.Kind == kind)) return null;
        var a = new TrickAction(kind);
        switch (kind)
        {
            case "shortcut":
                if (!Json.TryInt(action, "keyCode", out int code) || code is < 0 or > 127) return null;
                var mods = Json.Strings(action, "modifiers");
                if (mods is null || !mods.All(Moments.MODIFIER_NAMES.Contains)) return null;
                a = a with { KeyCode = code, Modifiers = mods.Distinct().Order().ToArray() };
                break;
            case "openApp":
                if (Json.Str(action, "path") is not { } path || !IsApp(path)) return null;
                a = a with { Path = path, Name = System.IO.Path.GetFileNameWithoutExtension(path) };
                break;
        }
        return new Trick(t.Id, g, a);
    }
}
