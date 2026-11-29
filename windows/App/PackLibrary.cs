// Installed packs on disk + decoded audio cache (port of macos/PackLibrary.swift). All paths stay inside ROOT.
using System.Text.Json;

namespace MechForAll;

sealed class PackLibrary
{
    public static readonly string ROOT = Path.Combine(Settings.ROOT, "packs");

    public Dictionary<string, (PackManifest Manifest, string Dir)> All { get; private set; } = []; // "custom.<slug>" → pack
    readonly Dictionary<string, float[]> decoded = [];  // file path → whole file, 44.1 k mono
    readonly HashSet<string> warmed = [];
    readonly object gate = new();

    public PackLibrary() => Reload();

    public void Reload()
    {
        var next = new Dictionary<string, (PackManifest, string)>();
        if (Directory.Exists(ROOT))
            foreach (var dir in Directory.GetDirectories(ROOT))
            {
                var slug = Path.GetFileName(dir);
                if (!Packs.IsValidSlug(slug)) continue;
                try
                {
                    var m = JsonSerializer.Deserialize<PackManifest>(File.ReadAllText(Path.Combine(dir, "pack.json")));
                    if (m is not null && m.Files.All(Packs.IsSafeFileName)) next[Packs.CUSTOM_PREFIX + slug] = (m, dir);
                }
                catch (Exception e) when (e is IOException or JsonException or UnauthorizedAccessException) { Log.Warn($"skipping pack {slug}: {e.Message}"); }
            }
        All = next;
    }

    public (string Id, string Name)[] Profiles(string device) =>
        All.Where(p => p.Value.Manifest.Device == device).Select(p => (p.Key, p.Value.Manifest.Name))
           .OrderBy(p => p.Name, StringComparer.CurrentCultureIgnoreCase).ToArray();

    float[] Whole(string path)
    {
        lock (gate) if (decoded.TryGetValue(path, out var hit)) return hit;
        var samples = AudioDecode.Decode(path) ?? [];
        lock (gate) decoded[path] = samples;
        return samples;
    }

    /// Conditioned samples for one slice (decodes the source file once).
    public float[] Samples(string id, PackSlice slice)
    {
        if (!All.TryGetValue(id, out var pack) || !Packs.IsSafeFileName(slice.File)) return [];
        var whole = Whole(Path.Combine(pack.Dir, slice.File));
        if (slice.Start is not { } start || slice.Duration is not { } duration) return Packs.Conditioned(whole);
        int from = Math.Min((int)(start * Synth.SAMPLE_RATE), whole.Length), to = Math.Min(from + (int)(duration * Synth.SAMPLE_RATE), whole.Length);
        return Packs.Conditioned(whole[from..to]);
    }

    /// Decode a pack's files in the background so its first keypress isn't late. Idempotent.
    public void Warm(string id)
    {
        if (!All.TryGetValue(id, out var pack) || !warmed.Add(id)) return;
        var paths = pack.Manifest.Files.Where(Packs.IsSafeFileName).Select(f => Path.Combine(pack.Dir, f)).ToArray();
        Task.Run(() => { foreach (var p in paths) Whole(p); });
    }

    // ---------- import / remove ----------

    /// Copies the picked folder or files into a new pack. Returns (id, note for the user). Throws PackException.
    public (string Id, string? Note) Import(string[] paths, string device)
    {
        bool isFolder = paths.Length == 1 && Directory.Exists(paths[0]);
        var files = (isFolder ? Directory.GetFiles(paths[0]) : paths)
            .Where(f => File.Exists(f) && !Path.GetFileName(f).StartsWith('.')).ToArray();
        if (files.Length > Packs.MAX_FILES_IN_PACK || files.Any(f => new FileInfo(f).Length > Packs.MAX_BYTES_PER_FILE)) throw PackException.TooBig();
        var fallbackName = Packs.CleanName(Path.GetFileName(isFolder ? paths[0].TrimEnd('\\', '/') : Path.GetDirectoryName(files.FirstOrDefault() ?? "") ?? "My pack"));
        if (fallbackName.Length == 0) fallbackName = "My pack";

        var byName = files.GroupBy(Path.GetFileName).ToDictionary(g => g.Key!, g => g.First(), StringComparer.OrdinalIgnoreCase);
        PackManifest manifest;
        string? note = null;
        if (files.FirstOrDefault(f => Path.GetFileName(f).Equals("config.json", StringComparison.OrdinalIgnoreCase)) is { } config)
        {
            JsonElement json;
            try { json = Json.Parse(File.ReadAllText(config)); } catch (JsonException) { throw PackException.BadConfig(); }
            manifest = Packs.FromMechvibes(json, device, fallbackName) ?? throw PackException.BadConfig();
            foreach (var f in manifest.Files)
            {
                if (!byName.ContainsKey(f)) throw PackException.Missing(f);
                if (Path.GetExtension(f).Equals(".ogg", StringComparison.OrdinalIgnoreCase)) throw PackException.Ogg();
            }
        }
        else
        {
            var audio = files.Where(f => Packs.AUDIO_EXTENSIONS.Contains(Path.GetExtension(f).TrimStart('.').ToLowerInvariant())).ToArray();
            int oggs = files.Count(f => Path.GetExtension(f).Equals(".ogg", StringComparison.OrdinalIgnoreCase));
            if (audio.Length == 0) throw oggs == 0 ? PackException.NoAudio() : PackException.Ogg();
            manifest = Packs.FromFiles(fallbackName, device, audio.Select(f => Path.GetFileName(f)!));
            if (oggs > 0) note = $"skipped {oggs} .ogg file{(oggs == 1 ? "" : "s")} (convert to .wav to use them)";
        }
        if (!manifest.Files.All(Packs.IsSafeFileName)) throw PackException.BadConfig();

        var slug = UniqueSlug(Packs.Slugify(manifest.Name));
        var dir = Path.Combine(ROOT, slug);
        var id = Packs.CUSTOM_PREFIX + slug;
        Directory.CreateDirectory(dir);
        try
        {
            foreach (var f in manifest.Files) File.Copy(byName[f], Path.Combine(dir, f));
            File.WriteAllText(Path.Combine(dir, "pack.json"), JsonSerializer.Serialize(manifest));
            All = new(All) { [id] = (manifest, dir) };
            var probe = manifest.Press.Concat(manifest.Release).Concat(manifest.Keyed.Values).Concat(manifest.Mouse.Values.SelectMany(l => l)).FirstOrDefault();
            if (probe is not null && Samples(id, probe).Length == 0) throw PackException.Undecodable(probe.File);
            return (id, note);
        }
        catch
        {
            TryDelete(dir); // never leave half a pack behind
            All = All.Where(p => p.Key != id).ToDictionary();
            throw;
        }
    }

    /// Only ever deletes a direct child of our packs folder.
    public bool Remove(string id)
    {
        if (!id.StartsWith(Packs.CUSTOM_PREFIX) || !All.ContainsKey(id)) return false;
        var slug = id[Packs.CUSTOM_PREFIX.Length..];
        var dir = Path.GetFullPath(Path.Combine(ROOT, slug));
        if (!Packs.IsValidSlug(slug) || Path.GetDirectoryName(dir) != Path.GetFullPath(ROOT)) return false;
        if (!TryDelete(dir)) return false;
        lock (gate) foreach (var k in decoded.Keys.Where(k => k.StartsWith(dir, StringComparison.OrdinalIgnoreCase)).ToArray()) decoded.Remove(k);
        All = All.Where(p => p.Key != id).ToDictionary();
        warmed.Remove(id);
        return true;
    }

    static bool TryDelete(string dir)
    {
        try { if (Directory.Exists(dir)) Directory.Delete(dir, recursive: true); return true; }
        catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Log.Warn($"couldn't remove {dir}: {e.Message}"); return false; }
    }

    static string UniqueSlug(string b)
    {
        var slug = b;
        for (int n = 2; Directory.Exists(Path.Combine(ROOT, slug)) || File.Exists(Path.Combine(ROOT, slug)); n++) slug = $"{b}-{n}";
        return slug;
    }
}
