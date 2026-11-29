// Tricks, sound packs and moments halves of the bridge (macos/TrickBridge, PackBridge, MomentBridge).
using System.Text.Json;

namespace MechForAll;

sealed partial class MainForm
{
    static readonly string MOMENTS_DIR = Path.Combine(Settings.ROOT, "moments");
    const int PREVIEW_SIZE = 96;
    const long MAX_MOMENT_FILE_BYTES = 25 * 1024 * 1024;
    const int FILE_PREFIX_LENGTH = 9; // "1a2b3c4d-" added so two "bruh.mp3" never collide
    const int MAX_SAFE_NAME = 80;

    // ---------- tricks ----------

    void ConfigureTricks() => tricks.Configure(settings.Tricks, settings.TricksEnabled);

    void FireTrick(Trick trick)
    {
        TrickRunner.Run(trick.Action, ToggleSounds);
        if (IsUIVisible) Js($"mech.trickFired({JsonSerializer.Serialize(trick.Trigger)}, {JsonSerializer.Serialize(TrickCatalog.Name(trick.Gesture))})");
    }

    /// null = not a tricks command; true = state changed, push it.
    bool? HandleTrickCommand(string cmd, JsonElement body)
    {
        switch (cmd)
        {
            case "setTrick":
                var trigger = Json.Str(body, "trigger");
                if (trigger is null || TrickCatalog.ParseGesture(Json.Str(body, "gesture")) is not { } g
                    || !body.TryGetProperty("action", out var action)) return false;
                if (Json.Str(action, "kind") == "none")
                {
                    if (!TrickCatalog.IsKnown(trigger, g)) return false;
                    settings.SetTrick(null, trigger, g);
                }
                else
                {
                    if (TrickCatalog.Validate(trigger, Json.Str(body, "gesture"), action) is not { } trick
                        || (trick.Action.Path is { } exe && !pickedApps.Contains(exe))) // only exes picked in our own dialog
                    {
                        Log.Warn($"rejected trick {trigger}/{g}");
                        return false;
                    }
                    settings.SetTrick(trick, trick.Trigger, trick.Gesture);
                }
                ConfigureTricks();
                return true;
            case "testTrick":
                var gesture = TrickCatalog.ParseGesture(Json.Str(body, "gesture"));
                if (settings.Tricks.FirstOrDefault(t => t.Trigger == Json.Str(body, "trigger") && t.Gesture == gesture) is { } found) FireTrick(found);
                return false;
            case "setTricksEnabled":
                if (Json.Bool(body, "value") is not { } on) return false;
                settings.TricksEnabled = on;
                ConfigureTricks();
                return true;
            case "openAccessibility": return false; // no such permission on Windows
            case "pickApp": PickApp(); return false;
            case "recordShortcut": tricks.StartRecording(); return false;
            case "cancelRecord": tricks.StopRecording(); return false;
            default: return null;
        }
    }

    IEnumerable<KeyValuePair<string, object?>> TrickState() => new Dictionary<string, object?>
    {
        ["tricksEnabled"] = settings.TricksEnabled,
        ["accessibility"] = true,
        ["tricks"] = settings.Tricks,
        ["trickActions"] = TrickCatalog.ACTIONS.Select(a => new { kind = a.Kind, name = a.Name, group = a.Group }),
        ["trickTriggers"] = TrickCatalog.TRIGGERS.Select(t => new { id = t.Id, name = t.Name, device = t.Device, gestures = t.Gestures.Select(TrickCatalog.Name) }),
    };

    void PickApp()
    {
        using var dialog = new OpenFileDialog
        {
            Filter = "Apps (*.exe)|*.exe",
            InitialDirectory = Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
            Title = "Pick an app to open",
        };
        if (dialog.ShowDialog(this) != DialogResult.OK || !TrickCatalog.IsApp(dialog.FileName)) return;
        pickedApps.Add(dialog.FileName);
        string icon;
        try { using var ico = Icon.ExtractAssociatedIcon(dialog.FileName); icon = ico is null ? "" : FrontApp.ImageDataUrl(ico.ToBitmap(), 32); }
        catch (Exception) { icon = ""; } // an icon is a nicety, never a blocker
        PushJson("pickedApp", new { path = dialog.FileName, name = Path.GetFileNameWithoutExtension(dialog.FileName), icon });
    }

    // ---------- sound packs ----------

    /// Plays from the selected custom pack. false = a built-in voice is selected, synthesize instead.
    bool PlayKeyboardPack(int code, bool isDown)
    {
        var id = settings.KeyboardProfileId;
        if (!packs.All.TryGetValue(id, out var pack)) return false;
        if (Packs.SliceFor(pack.Manifest, code, isDown) is { } slice)
            sound.Play(PackKey(id, slice), (float)settings.KeyboardVolume, (float)settings.PitchWobble, Realism.KeyPan(code), () => packs.Samples(id, slice));
        return true;
    }

    bool PlayMousePack(MouseSound s, int v)
    {
        var id = settings.MouseProfileId;
        if (!packs.All.TryGetValue(id, out var pack)) return false;
        if (Packs.SliceFor(pack.Manifest, s, v) is { } slice)
            sound.Play(PackKey(id, slice), (float)settings.MouseVolume, (float)settings.PitchWobble, Realism.MOUSE_PAN, () => packs.Samples(id, slice));
        return true;
    }

    static string PackKey(string id, PackSlice slice) => $"p/{id}/{slice.File}/{slice.Start ?? -1}";

    bool? HandlePackCommand(string cmd, JsonElement body)
    {
        switch (cmd)
        {
            case "importPack":
                var device = Json.Str(body, "device");
                if (device is not ("keyboard" or "mouse")) return false;
                PickPack(device);
                return false;
            case "removePack":
                if (Json.Str(body, "id") is not { } id || !packs.All.TryGetValue(id, out var pack)) return false;
                var name = pack.Manifest.Name;
                if (!packs.Remove(id)) { Toast("error", $"Couldn't remove {name}."); return false; }
                if (settings.KeyboardProfileId == id) settings.SetKeyboardProfile(Recipes.KEYBOARD[0].Id);
                if (settings.MouseProfileId == id) settings.SetMouseProfile(Recipes.MOUSE[0].Id);
                sound.Forget($"p/{id}/");
                Toast("ok", $"Removed {name}");
                return true;
            default:
                return null;
        }
    }

    /// One dialog for both: pick a few sounds (Ctrl+A for a whole folder), or a Mechvibes config.json to import its folder.
    void PickPack(string device)
    {
        var audio = string.Join(';', Packs.AUDIO_EXTENSIONS.Select(e => "*." + e));
        using var dialog = new OpenFileDialog
        {
            Multiselect = true,
            Title = "Pick sounds (Ctrl+A for a whole folder), or a Mechvibes pack's config.json",
            Filter = $"Sounds or Mechvibes config.json|{audio};config.json",
        };
        if (dialog.ShowDialog(this) != DialogResult.OK || dialog.FileNames.Length == 0) return;
        var config = dialog.FileNames.FirstOrDefault(f => Path.GetFileName(f).Equals("config.json", StringComparison.OrdinalIgnoreCase));
        string[] picked = config is not null ? [Path.GetDirectoryName(config)!] : dialog.FileNames;
        ImportPack(picked, device);
    }

    /// Copying + decoding a pack can take a while: do it off the UI (= input hook) thread.
    async void ImportPack(string[] picked, string device)
    {
        Toast("ok", "importing…");
        try
        {
            var (id, note) = await Task.Run(() => packs.Import(picked, device));
            if (device == "keyboard") settings.SetKeyboardProfile(id, CustomIds("keyboard")); else settings.SetMouseProfile(id, CustomIds("mouse"));
            Toast("ok", $"Added {packs.All[id].Manifest.Name} ✦" + (note is null ? "" : $", {note}"));
            PushState();
        }
        catch (PackException e) { Toast("error", e.Message); }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            Log.Warn("pack import failed: " + e);
            Toast("error", "Couldn't import that pack.");
        }
    }

    // ---------- moments (meme deck) ----------

    static bool IsMomentFile(string path)
    {
        try
        {
            var full = Path.GetFullPath(path);
            return string.Equals(Path.GetDirectoryName(full), Path.GetFullPath(MOMENTS_DIR), StringComparison.OrdinalIgnoreCase) && File.Exists(full);
        }
        catch (Exception e) when (e is ArgumentException or NotSupportedException or PathTooLongException) { return false; }
    }

    void KeyCombo(int code, string[] modifiers)
    {
        if (code == MUTE_HOTKEY.KeyCode && modifiers.SequenceEqual(MUTE_HOTKEY.Modifiers) && !tricks.IsRecording)
        {
            ToggleSounds(); // works while muted too; never swallowed
            return;
        }
        if (!settings.Enabled || !settings.DeckEnabled || IsQuietHere || tricks.IsRecording) return;
        double now = InputHook.Now;
        foreach (var m in Moments.Matching(moments, code, modifiers).ToArray())
            if (momentThrottle.Allow(m.Id, now)) FireMoment(m);
    }

    void FireMoment(Moment m)
    {
        float volume = (float)settings.KeyboardVolume;
        if (m.SoundPath is { } p && IsMomentFile(p))
            sound.PlaySolo($"moment/{m.Id}/{p}", volume, () => Packs.Conditioned(AudioDecode.Decode(p) ?? [], Moments.SOUND_SECONDS));
        else
            sound.PlaySolo("moment/jingle", volume, Synth.Jingle);
        deck.Show(m.Caption, m.ImagePath is { } img && IsMomentFile(img) ? img : null);
        if (IsUIVisible) Js($"mech.momentFired({JsonSerializer.Serialize(m.Id)})");
    }

    bool? HandleMomentCommand(string cmd, JsonElement body)
    {
        var id = Json.Str(body, "id");
        switch (cmd)
        {
            case "saveMoment":
                if (!body.TryGetProperty("moment", out var raw) || Moments.Validate(raw, moments, IsMomentFile) is not { } m)
                {
                    Toast("error", "That moment needs a shortcut and a caption (60 letters max).");
                    return false;
                }
                var old = moments.FirstOrDefault(x => x.Id == m.Id);
                SaveMoments(old is null ? [.. moments, m] : moments.Select(x => x.Id == m.Id ? m : x).ToArray());
                foreach (var f in new[] { old?.SoundPath, old?.ImagePath }.OfType<string>().Where(f => f != m.SoundPath && f != m.ImagePath)) DeleteIfOrphan(f);
                sound.Forget($"moment/{m.Id}/");
                return true;
            case "removeMoment":
                if (moments.FirstOrDefault(x => x.Id == id) is not { } gone) return false;
                SaveMoments(moments.Where(x => x.Id != id).ToArray());
                foreach (var f in new[] { gone.SoundPath, gone.ImagePath }.OfType<string>()) DeleteIfOrphan(f);
                return true;
            case "setMomentEnabled":
                if (Json.Bool(body, "value") is not { } on || !moments.Any(x => x.Id == id)) return false;
                SaveMoments(moments.Select(x => x.Id == id ? x with { Enabled = on } : x).ToArray());
                return true;
            case "testMoment":
                if (moments.FirstOrDefault(x => x.Id == id) is { } test) FireMoment(test);
                return false;
            case "setDeckEnabled":
                if (Json.Bool(body, "value") is not { } deckOn) return false;
                settings.DeckEnabled = deckOn;
                return true;
            case "pickMomentFile":
                var kind = Json.Str(body, "kind");
                if (kind is not ("sound" or "image")) return false;
                PickMomentFile(kind);
                return false;
            default:
                return null;
        }
    }

    IEnumerable<KeyValuePair<string, object?>> MomentState() => new Dictionary<string, object?>
    {
        ["room"] = settings.Room,
        ["deckEnabled"] = settings.DeckEnabled,
        ["moments"] = moments.Select(m => new
        {
            id = m.Id, keyCode = m.KeyCode, modifiers = m.Modifiers, caption = m.Caption, enabled = m.Enabled,
            soundName = DisplayName(m.SoundPath), imageName = DisplayName(m.ImagePath), imagePreview = Preview(m.ImagePath),
        }),
    };

    void SaveMoments(Moment[] list)
    {
        moments = list;
        settings.Moments = list;
    }

    static string DisplayName(string? path) => path is null ? "" : Path.GetFileName(path) is var n && n.Length > FILE_PREFIX_LENGTH ? n[FILE_PREFIX_LENGTH..] : "";

    string Preview(string? path)
    {
        if (path is null || !IsMomentFile(path)) return "";
        if (momentPreviews.TryGetValue(path, out var hit)) return hit;
        return momentPreviews[path] = RenderPreview(path);
    }

    static string RenderPreview(string path)
    {
        try { using var img = Image.FromStream(new MemoryStream(File.ReadAllBytes(path))); return FrontApp.ImageDataUrl(img, PREVIEW_SIZE); }
        catch (Exception e) when (e is IOException or ArgumentException or OutOfMemoryException or UnauthorizedAccessException) { return ""; }
    }

    void DeleteIfOrphan(string path)
    {
        if (!IsMomentFile(path) || moments.Any(m => m.SoundPath == path || m.ImagePath == path)) return;
        try { File.Delete(path); } catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Log.Warn($"couldn't delete {path}: {e.Message}"); }
        momentPreviews.Remove(path);
    }

    void PickMomentFile(string kind)
    {
        var exts = kind == "sound" ? Packs.AUDIO_EXTENSIONS : Moments.IMAGE_EXTENSIONS;
        using var dialog = new OpenFileDialog
        {
            Title = kind == "sound" ? "Pick a meme sound" : "Pick a meme picture (GIFs move!)",
            Filter = $"{(kind == "sound" ? "Sounds" : "Pictures")}|{string.Join(';', exts.Select(e => "*." + e))}",
        };
        if (dialog.ShowDialog(this) != DialogResult.OK) return;
        AddMomentFile(dialog.FileName, kind);
    }

    /// Copy + decode off the UI (= input hook) thread, then hand the result to the UI.
    async void AddMomentFile(string source, string kind)
    {
        var (error, picked) = await Task.Run(() => CopyMomentFile(source, kind));
        if (error is not null) { Toast("error", error); return; }
        if (picked is null) return;
        if (kind == "image") momentPreviews[picked.Path] = picked.Preview;
        PushJson("pickedMomentFile", new { kind, path = picked.Path, name = picked.Name, preview = picked.Preview });
    }

    sealed record PickedMomentFile(string Path, string Name, string Preview);

    /// Copies a picked file into our moments folder. Returns a friendly error, or the new file. Runs on a worker thread.
    static (string? Error, PickedMomentFile? File) CopyMomentFile(string source, string kind)
    {
        var ext = Path.GetExtension(source).TrimStart('.').ToLowerInvariant();
        if (kind == "sound" && ext == "ogg") return (PackException.Ogg().Message, null);
        if (!(kind == "sound" ? Packs.AUDIO_EXTENSIONS : Moments.IMAGE_EXTENSIONS).Contains(ext)) return ("That file type isn't supported.", null);
        var info = new FileInfo(source);
        if (!info.Exists) return ("That file is gone.", null);
        if (info.Length > MAX_MOMENT_FILE_BYTES) return ("Keep it under 25 MB, please.", null);
        var safeName = Path.GetFileName(source).TrimStart('.');
        if (safeName.Length > MAX_SAFE_NAME) safeName = safeName[^MAX_SAFE_NAME..]; // keep the extension
        var dest = Path.Combine(MOMENTS_DIR, $"{Guid.NewGuid().ToString("N")[..8]}-{safeName}");
        try
        {
            Directory.CreateDirectory(MOMENTS_DIR);
            File.Copy(source, dest);
        }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException)
        {
            Log.Warn("couldn't copy moment file: " + e.Message);
            return ("Couldn't copy that file.", null);
        }
        string preview = kind == "image" ? RenderPreview(dest) : "";
        bool playable = kind == "sound" ? Packs.Conditioned(AudioDecode.Decode(dest) ?? []).Length > 0 : preview.Length > 0;
        if (!playable)
        {
            try { File.Delete(dest); } catch (IOException) { }
            return (kind == "sound" ? PackException.Undecodable(Path.GetFileName(source)).Message : "Couldn't open that image.", null);
        }
        return (null, new PickedMomentFile(dest, Path.GetFileName(source), preview));
    }
}
