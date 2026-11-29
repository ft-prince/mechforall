// JS ⇄ native bridge. Same commands and state shape as macos/main.swift; everything from the web view is
// validated here before it touches settings.
using System.Text.Json;

namespace MechForAll;

sealed partial class MainForm
{
    void OnMessage(string json)
    {
        JsonElement body;
        try { body = Json.Parse(json); } catch (JsonException) { return; }
        if (Json.Str(body, "cmd") is not { } cmd) return;
        bool? flag = Json.Bool(body, "value");
        double? number = Json.Num(body, "value");
        string? text = Json.Str(body, "value");
        switch (cmd)
        {
            case "ready": break;
            case "setEnabled": if (flag is { } a) settings.Enabled = a; break;
            case "setMouseEnabled": if (flag is { } b) settings.MouseEnabled = b; break;
            case "setKeyboardProfile": if (text is not null) settings.SetKeyboardProfile(text, CustomIds("keyboard")); break;
            case "setMouseProfile": if (text is not null) settings.SetMouseProfile(text, CustomIds("mouse")); break;
            // Mixer sliders: the UI already shows the value, so no full state push (and only a debounced save) per drag tick.
            case "setRoom": if (number is { } r) { settings.Room = r; sound.Room = settings.Room; } return;
            case "setKeyboardVolume": if (number is { } kv) settings.KeyboardVolume = kv; return;
            case "setMouseVolume": if (number is { } mv) settings.MouseVolume = mv; return;
            case "setPitchWobble": if (number is { } w) settings.PitchWobble = w; return;
            case "setLaunchAtLogin": if (flag is { } login) SetLaunchAtLogin(login); break;
            case "restartInput": hook.Restart(); break; // the permission sticker's "try again" when hooks failed
            case "press":
                if (Json.TryInt(body, "code", out int code) && code is >= 0 and <= 127 && Json.Bool(body, "down") is { } down) KeyEvent(code, down, echo: false);
                return;
            case "mousePress":
                if (ParseButton(Json.Str(body, "button")) is { } button && Json.Bool(body, "down") is { } mdown) MouseEvent(button, mdown, echo: false);
                return;
            case "mouseScroll": ScrollEvent(1, echo: false); return;
            case "listApps": PushApps(); return;
            case "setAppMuted":
                if (Json.Str(body, "bundleId") is { } id && Settings.IsValidAppId(id) && Json.Bool(body, "muted") is { } muted)
                {
                    settings.SetApp(id, muted);
                    PushApps();
                }
                break;
            case "openPermissions": return; // Windows needs no permission to hear keys
            case "openPortfolio": OpenPortfolio(); return;
            default:
                var changed = HandleTrickCommand(cmd, body) ?? HandlePackCommand(cmd, body) ?? HandleMomentCommand(cmd, body);
                if (changed is null) { Log.Warn($"unknown bridge command {cmd}"); return; }
                if (changed == false) return;
                break;
        }
        PushState();
    }

    // ---------- native → JS ----------

    void Js(string call)
    {
        if (web.CoreWebView2 is { IsSuspended: false } core) _ = core.ExecuteScriptAsync("window.mech && " + call); // suspended = hidden; state is re-pushed on show
    }

    static readonly JsonSerializerOptions BRIDGE_JSON = new(Settings.JSON) { WriteIndented = false, DefaultIgnoreCondition = System.Text.Json.Serialization.JsonIgnoreCondition.Never };

    void PushJson(string fn, object value) => Js($"mech.{fn}({JsonSerializer.Serialize(value, BRIDGE_JSON)})");

    /// Listing processes + icons can take seconds on a busy machine: never on the UI (= input hook) thread.
    async void PushApps()
    {
        var muted = settings.MutedApps;
        try { PushJson("apps", await Task.Run(() => FrontApp.AppList(muted))); }
        catch (Exception e) { Log.Warn("app list failed: " + e.Message); }
    }

    ISet<string> CustomIds(string device) => packs.Profiles(device).Select(p => p.Id).ToHashSet();

    /// The stored id, unless it points at a pack that's gone: then the first built-in voice.
    static string CurrentProfileId(string id, Recipe[] recipes, ISet<string> custom) => recipes.Any(r => r.Id == id) || custom.Contains(id) ? id : recipes[0].Id;

    void PushState()
    {
        packs.Warm(settings.KeyboardProfileId); // no-ops for built-in voices and already-warm packs
        packs.Warm(settings.MouseProfileId);
        WarmVoices();                            // no-op once the selected voices are cached
        var muted = settings.MutedApps;
        object? frontApp = front.LastOther is { } app ? new { name = app.Name, bundleId = app.Id, muted = muted.Contains(app.Id) } : null;
        var state = new Dictionary<string, object?>
        {
            ["platform"] = "windows",
            ["enabled"] = settings.Enabled, ["mouseEnabled"] = settings.MouseEnabled,
            ["keyboardProfile"] = CurrentProfileId(settings.KeyboardProfileId, Recipes.KEYBOARD, CustomIds("keyboard")),
            ["mouseProfile"] = CurrentProfileId(settings.MouseProfileId, Recipes.MOUSE, CustomIds("mouse")),
            ["keyboardVolume"] = settings.KeyboardVolume, ["mouseVolume"] = settings.MouseVolume, ["pitchWobble"] = settings.PitchWobble,
            ["permission"] = hook.IsRunning, ["audioProblem"] = sound.Problem, ["keyCount"] = keyCount, ["clickCount"] = clickCount,
            ["keyboardProfiles"] = Recipes.KEYBOARD.Select(r => (object)new { id = r.Id, name = r.Name, family = r.Family }).Concat(PackProfiles("keyboard")),
            ["mouseProfiles"] = Recipes.MOUSE.Select(r => (object)new { id = r.Id, name = r.Name }).Concat(PackProfiles("mouse")),
            ["mutedApps"] = muted.Order(StringComparer.OrdinalIgnoreCase), ["frontApp"] = frontApp,
            ["launchAtLogin"] = LoginItem.IsOn,
            ["muteHotkey"] = new { keyCode = MUTE_HOTKEY.KeyCode, modifiers = MUTE_HOTKEY.Modifiers },
            ["detectedKeys"] = knownKeys.Order(), ["detectedButtons"] = Array.Empty<int>(), // extra mouse buttons arrive as keys on Windows
        };
        foreach (var (k, v) in TrickState().Concat(MomentState())) state[k] = v;
        PushJson("state", state);
        tray.Text = settings.Enabled ? "MechForAll" : "MechForAll (muted)";
    }

    IEnumerable<object> PackProfiles(string device) =>
        packs.Profiles(device).Select(p => (object)new { id = p.Id, name = p.Name, family = "custom", custom = true });

    void Toast(string kind, string text) => PushJson("toast", new { kind, text });
}
