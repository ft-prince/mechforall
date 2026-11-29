// Settings in %APPDATA%\MechForAll\settings.json, with defaults + clamping. Setters ignore invalid input.
// Same keys and defaults as the macOS UserDefaults, so behaviour matches.
using System.Text.Json;
using System.Text.Json.Serialization;

namespace MechForAll;

sealed class Settings
{
    public static readonly string ROOT = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MechForAll"); // local: packs can be big, paths are machine-specific
    static readonly string FILE = Path.Combine(ROOT, "settings.json");
    const double PITCH_WOBBLE_MAX = 0.2;
    const int MAX_APP_ID_LENGTH = 255;
    public const int MAX_SEEN_KEYS = 128;

    public static readonly JsonSerializerOptions JSON = new()
    {
        WriteIndented = true,
        Converters = { new JsonStringEnumConverter(JsonNamingPolicy.CamelCase) },
        DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull,
    };

    sealed record Data
    {
        public bool Enabled { get; init; } = true;
        public bool MouseEnabled { get; init; } = true;
        public double KeyboardVolume { get; init; } = 0.7;
        public double MouseVolume { get; init; } = 0.6;
        public double PitchWobble { get; init; } = 0.04;
        public string KeyboardProfile { get; init; } = Recipes.KEYBOARD[0].Id;
        public string MouseProfile { get; init; } = Recipes.MOUSE[0].Id;
        public double Room { get; init; } = 0.25;
        public bool DeckEnabled { get; init; } = true;
        public Moment[]? Moments { get; init; } // null = never seeded: use the defaults
        public bool TricksEnabled { get; init; } = true;
        public Trick[] Tricks { get; init; } = [];
        public string[] MutedApps { get; init; } = [];
        public int[] SeenKeys { get; init; } = [];
    }

    Data d = Load();

    static Data Load()
    {
        try { return File.Exists(FILE) ? JsonSerializer.Deserialize<Data>(File.ReadAllText(FILE), JSON) ?? new() : new(); }
        catch (Exception e) when (e is JsonException or IOException or UnauthorizedAccessException)
        {
            Log.Warn("settings unreadable, starting fresh: " + e.Message);
            return new();
        }
    }

    const int SAVE_DEBOUNCE_MS = 300; // a dragged slider sends dozens of values; write the file once it settles
    readonly object fileLock = new();
    System.Threading.Timer? saveTimer;

    /// Memory updates now (every reader sees it at once); the disk write is debounced onto a pool thread,
    /// so the UI thread, which also runs the input hooks, never waits on the disk.
    void Save(Data next)
    {
        d = next;
        saveTimer ??= new System.Threading.Timer(_ => Flush());
        saveTimer.Change(SAVE_DEBOUNCE_MS, Timeout.Infinite);
    }

    /// Write the latest settings now (also called on quit so nothing is lost).
    public void Flush()
    {
        var snapshot = d; // records are immutable: this is a consistent copy
        lock (fileLock)
        {
            try
            {
                Directory.CreateDirectory(ROOT);
                var tmp = FILE + ".tmp";
                File.WriteAllText(tmp, JsonSerializer.Serialize(snapshot, JSON));
                File.Move(tmp, FILE, overwrite: true); // atomic-ish: a crash mid-write never leaves half a file
            }
            catch (Exception e) when (e is IOException or UnauthorizedAccessException) { Log.Warn("couldn't save settings: " + e.Message); }
        }
    }

    static double Unit(double v) => Math.Clamp(v, 0, 1);

    public bool Enabled { get => d.Enabled; set => Save(d with { Enabled = value }); }
    public bool MouseEnabled { get => d.MouseEnabled; set => Save(d with { MouseEnabled = value }); }
    public double KeyboardVolume { get => d.KeyboardVolume; set { if (double.IsFinite(value)) Save(d with { KeyboardVolume = Unit(value) }); } }
    public double MouseVolume { get => d.MouseVolume; set { if (double.IsFinite(value)) Save(d with { MouseVolume = Unit(value) }); } }
    public double PitchWobble { get => d.PitchWobble; set { if (double.IsFinite(value)) Save(d with { PitchWobble = Math.Clamp(value, 0, PITCH_WOBBLE_MAX) }); } }
    public double Room { get => d.Room; set { if (double.IsFinite(value)) Save(d with { Room = Unit(value) }); } }
    public bool DeckEnabled { get => d.DeckEnabled; set => Save(d with { DeckEnabled = value }); }
    public bool TricksEnabled { get => d.TricksEnabled; set => Save(d with { TricksEnabled = value }); }

    /// May be a built-in recipe id or "custom.<slug>"; callers resolve packs.
    public string KeyboardProfileId => d.KeyboardProfile;
    public string MouseProfileId => d.MouseProfile;
    public Recipe KeyboardProfile => Recipes.KEYBOARD.FirstOrDefault(r => r.Id == d.KeyboardProfile) ?? Recipes.KEYBOARD[0];
    public Recipe MouseProfile => Recipes.MOUSE.FirstOrDefault(r => r.Id == d.MouseProfile) ?? Recipes.MOUSE[0];

    public void SetKeyboardProfile(string id, ISet<string>? custom = null)
    {
        if (Recipes.KEYBOARD.Any(r => r.Id == id) || custom?.Contains(id) == true) Save(d with { KeyboardProfile = id });
    }

    public void SetMouseProfile(string id, ISet<string>? custom = null)
    {
        if (Recipes.MOUSE.Any(r => r.Id == id) || custom?.Contains(id) == true) Save(d with { MouseProfile = id });
    }

    /// Seeded with Ctrl+C/V/Z/S once; after that the user owns the list (deleting a default sticks).
    public Moment[] Moments
    {
        // a hand-edited settings.json must not crash us or smuggle odd ids into JS calls
        get => d.Moments?.Where(m => m is { Id: not null, Caption: not null, Modifiers: not null } && MechForAll.Moments.IsValidId(m.Id)).ToArray()
               ?? MechForAll.Moments.DEFAULTS;
        set => Save(d with { Moments = value });
    }

    /// Unknown triggers (e.g. from an older version) are dropped, never a crash.
    public Trick[] Tricks => (d.Tricks ?? []).Where(t => t is { Trigger: not null, Action.Kind: not null } && TrickCatalog.IsKnown(t.Trigger, t.Gesture)).ToArray();

    public void SetTrick(Trick? trick, string trigger, Gesture gesture) =>
        Save(d with { Tricks = Tricks.Where(t => !(t.Trigger == trigger && t.Gesture == gesture)).Concat(trick is null ? [] : [trick]).ToArray() });

    /// Every key code ever pressed, so the desk can draw what this keyboard really has (numpad, F13+, macro keys).
    public int[] SeenKeys => (d.SeenKeys ?? []).Where(c => c is >= 0 and <= 127).Distinct().Take(MAX_SEEN_KEYS).ToArray();
    public void SetSeenKeys(IEnumerable<int> keys) =>
        Save(d with { SeenKeys = keys.Where(c => c is >= 0 and <= 127).Distinct().Order().Take(MAX_SEEN_KEYS).ToArray() });

    public ISet<string> MutedApps => d.MutedApps.ToHashSet(StringComparer.OrdinalIgnoreCase);

    public void SetApp(string appId, bool muted)
    {
        if (!IsValidAppId(appId)) return;
        var next = MutedApps;
        if (muted) next.Add(appId); else next.Remove(appId);
        Save(d with { MutedApps = next.Order(StringComparer.OrdinalIgnoreCase).ToArray() });
    }

    /// Apps are identified by their exe name ("zoom.exe"), the closest Windows has to a macOS bundle id.
    public static bool IsValidAppId(string id) =>
        id.Length is > 0 and <= MAX_APP_ID_LENGTH && id.All(c => char.IsLetterOrDigit(c) || c is '.' or '-' or '_' or ' ');
}
