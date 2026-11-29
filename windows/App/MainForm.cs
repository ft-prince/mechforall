// The window (WebView2 showing ../ui, the same UI as macOS), the tray icon, and input → sound.
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace MechForAll;

sealed partial class MainForm : Form
{
    /// Sizes are logical (96-dpi) pixels = CSS pixels in the page; scaled to the monitor's DPI before use.
    /// A 150 % laptop would otherwise hand the page two thirds of the width it was designed for.
    static readonly Size WINDOW_SIZE = new(1200, 760);
    /// The smallest page the layout is drawn for. A smaller window zooms the page out instead of breaking it.
    static readonly Size DESIGN_MIN = new(1040, 660);
    static readonly Size WINDOW_MIN = new(720, 460);
    const float LOGICAL_DPI = 96f;
    static readonly Color ROOM_COLOR = Color.FromArgb(0xd9, 0xd8, 0xd3); // the UI's ground, shown before it paints
    const string UI_HOST = "app.mechforall"; // virtual host the ui folder is served from (never hits the network)
    const string PORTFOLIO_URL = "https://ftprince.in";
    const int WATCHDOG_MS = 5000;           // how often we check that Windows didn't silently drop our hooks
    const uint HOOK_SILENCE_GRACE_MS = 2000; // input newer than the hook's last event by this much = hooks are dead
    const int TRAY_SLIDER_WIDTH = 170;
    const int PERCENT = 100;
    /// Ctrl+Alt+M toggles all sounds from anywhere (M = macOS key code 46). Fixed on purpose; the UI shows it as a hint.
    static readonly (int KeyCode, string[] Modifiers) MUTE_HOTKEY = (46, ["ctrl", "opt"]);

    readonly WebView2 web = new() { Dock = DockStyle.Fill, DefaultBackgroundColor = ROOM_COLOR };
    readonly NotifyIcon tray = new();
    readonly SoundEngine sound = new();
    readonly PackLibrary packs = new();
    readonly MemeDeck deck = new();
    readonly InputHook hook = new();
    readonly Settings settings = new();
    readonly TrickEngine tricks = new();
    readonly FrontApp front = new();
    readonly MomentThrottle momentThrottle = new();
    readonly Dictionary<string, string> momentPreviews = [];
    Moment[] moments;
    readonly System.Windows.Forms.Timer watchdog = new() { Interval = WATCHDOG_MS };
    readonly HashSet<string> pickedApps = new(StringComparer.OrdinalIgnoreCase); // openApp tricks may only use exes the user picked
    readonly HashSet<int> knownKeys;  // in-memory copy of settings.SeenKeys
    readonly bool startHidden; // launched at login with --hidden: tray only until the user opens the window
    bool allowShow, webStarted;
    int keyCount, clickCount;
    bool quitting;

    public MainForm(bool startHidden = false)
    {
        this.startHidden = startHidden;
        Text = "MechForAll";
        FormBorderStyle = FormBorderStyle.Sizable;
        StartPosition = FormStartPosition.Manual;
        FitToScreen();
        BackColor = ROOM_COLOR;
        Icon = AppIcon();
        Controls.Add(web);

        moments = settings.Moments;
        knownKeys = [.. settings.SeenKeys];
        sound.Room = settings.Room;
        var ui = SynchronizationContext.Current ?? throw new InvalidOperationException("MainForm must be created on the UI thread");
        void Post(Action action) => ui.Post(_ => action(), null);
        hook.Post = Post;
        tricks.Post = Post;
        pickedApps.UnionWith(settings.Tricks.Select(t => t.Action.Path).OfType<string>());
        hook.OnKey = (code, down) => KeyEvent(code, down, echo: true);
        hook.OnMouse = (button, down) => MouseEvent(button, down, echo: true);
        hook.OnScroll = dir => ScrollEvent(dir, echo: true);
        hook.OnKeyCombo = KeyCombo;
        hook.Filter = e => tricks.Handle(e);
        tricks.OnFire = FireTrick;
        tricks.OnRecorded = (code, mods) => PushJson("recorded", new { keyCode = code, modifiers = mods });
        ConfigureTricks();
        front.OnChange = () => { if (IsUIVisible) PushState(); };
        sound.OnProblemChanged = () => { if (IsUIVisible) PushState(); };
        hook.Start();
        watchdog.Tick += (_, _) => CheckHooks();
        watchdog.Start();
        Microsoft.Win32.SystemEvents.SessionSwitch += (_, _) => hook.ResetHeld(); // Win+L / user switch eats key-ups
        WarmVoices();
        BuildTray();
    }

    /// The web UI only loads once the window is first shown (a hidden login start never pays for it).
    void EnsureWeb()
    {
        if (webStarted) return;
        webStarted = true;
        _ = InitWebAsync();
    }

    protected override void SetVisibleCore(bool value)
    {
        if (startHidden && !allowShow)
        {
            value = false;
            if (!IsHandleCreated) CreateHandle(); // the form still needs a handle for timers, dialogs and the tray
        }
        base.SetVisibleCore(value);
    }

    static Icon AppIcon()
    {
        var path = Path.Combine(AppContext.BaseDirectory, "AppIcon.ico");
        return File.Exists(path) ? new Icon(path) : Icon.ExtractAssociatedIcon(Application.ExecutablePath) ?? SystemIcons.Application;
    }

    // ---------- window ----------

    async Task InitWebAsync()
    {
        try
        {
            var dataDir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "MechForAll", "WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, dataDir);
            await web.EnsureCoreWebView2Async(env);
            Log.Info($"WebView2 {env.BrowserVersionString} ready");
        }
        catch (Exception e) when (e is WebView2RuntimeNotFoundException or System.Runtime.InteropServices.COMException)
        {
            Log.Warn("WebView2 unavailable: " + e.Message);
            MessageBox.Show("MechForAll needs the Microsoft Edge WebView2 Runtime (built into Windows 11).\nInstall it from go.microsoft.com/fwlink/p/?LinkId=2124703, then open MechForAll again.",
                            "MechForAll", MessageBoxButtons.OK, MessageBoxIcon.Warning);
            return;
        }
        var core = web.CoreWebView2;
        var s = core.Settings;
        s.AreDefaultContextMenusEnabled = false;
        s.AreBrowserAcceleratorKeysEnabled = false; // no F5 reload / Ctrl+F find inside the app
        s.IsZoomControlEnabled = false;
        s.IsStatusBarEnabled = false;
#if !DEBUG
        s.AreDevToolsEnabled = false;
#endif
        var uiDir = Path.Combine(AppContext.BaseDirectory, "ui");
        if (!File.Exists(Path.Combine(uiDir, "index.html")))
        {
            MessageBox.Show("The ui folder is missing next to MechForAll.exe. Re-extract the zip.", "MechForAll", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return;
        }
        core.SetVirtualHostNameToFolderMapping(UI_HOST, uiDir, CoreWebView2HostResourceAccessKind.DenyCors);
        core.NewWindowRequested += (_, e) => e.Handled = true; // links never open browser windows inside the app
        core.NavigationStarting += (_, e) => { if (!e.Uri.StartsWith($"https://{UI_HOST}/")) e.Cancel = true; };
        core.WebMessageReceived += (_, e) => OnMessage(e.WebMessageAsJson);
        core.NavigationCompleted += (_, e) => { if (!e.IsSuccess) Log.Warn($"ui failed to load: {e.WebErrorStatus}"); };
        FitZoom();
        core.Navigate($"https://{UI_HOST}/index.html");
    }

    protected override void OnHandleCreated(EventArgs e)
    {
        base.OnHandleCreated(e);
        int color = ROOM_COLOR.R | ROOM_COLOR.G << 8 | ROOM_COLOR.B << 16, dark = 0; // COLORREF is 0x00BBGGRR; light title bar
        Native.DwmSetWindowAttribute(Handle, Native.DWMWA_USE_IMMERSIVE_DARK_MODE, ref dark, sizeof(int));
        Native.DwmSetWindowAttribute(Handle, Native.DWMWA_CAPTION_COLOR, ref color, sizeof(int)); // Windows 11; ignored on 10
    }

    /// Closing the window keeps clacking from the tray, like the macOS menu bar app.
    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!quitting && e.CloseReason == CloseReason.UserClosing)
        {
            e.Cancel = true;
            Hide();
            return;
        }
        base.OnFormClosing(e);
    }

    protected override void OnVisibleChanged(EventArgs e)
    {
        base.OnVisibleChanged(e);
        if (Visible) { EnsureWeb(); ResumeWeb(); }
        else SuspendWeb();
        if (IsUIVisible) PushState(); // refresh counters after being hidden
    }

    /// Hidden in the tray, the page is the biggest memory user: let WebView2 suspend it and trim memory.
    async void SuspendWeb()
    {
        if (web.CoreWebView2 is not { } core || core.IsSuspended) return;
        try
        {
            core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Low;
            await core.TrySuspendAsync();
        }
        catch (Exception e) when (e is InvalidOperationException or System.Runtime.InteropServices.COMException) { Log.Warn("couldn't suspend web view: " + e.Message); }
    }

    void ResumeWeb()
    {
        if (web.CoreWebView2 is not { } core) return;
        try
        {
            if (core.IsSuspended) core.Resume();
            core.MemoryUsageTargetLevel = CoreWebView2MemoryUsageTargetLevel.Normal;
        }
        catch (Exception e) when (e is InvalidOperationException or System.Runtime.InteropServices.COMException) { Log.Warn("couldn't resume web view: " + e.Message); }
    }

    float DpiScale => DeviceDpi / LOGICAL_DPI;

    /// Default size in this monitor's pixels, never bigger than the screen it opens on (minus the taskbar).
    void FitToScreen()
    {
        var area = Screen.FromPoint(Cursor.Position).WorkingArea;
        var frame = SizeFromClientSize(Size.Empty);
        var want = LogicalToDeviceUnits(WINDOW_SIZE);
        ClientSize = new(Math.Min(want.Width, area.Width - frame.Width), Math.Min(want.Height, area.Height - frame.Height));
        MinimumSize = SizeFromClientSize(LogicalToDeviceUnits(WINDOW_MIN));
        Location = new(area.Left + (area.Width - Width) / 2, area.Top + (area.Height - Height) / 2);
    }

    /// Below the design size, zoom the whole page out so it keeps its layout; at or above it, the layout stretches.
    void FitZoom()
    {
        if (ClientSize.Width == 0 || ClientSize.Height == 0) return; // minimized
        double cssW = ClientSize.Width / DpiScale, cssH = ClientSize.Height / DpiScale;
        double zoom = Math.Min(1, Math.Min(cssW / DESIGN_MIN.Width, cssH / DESIGN_MIN.Height));
        if (Math.Abs(web.ZoomFactor - zoom) > 0.001) web.ZoomFactor = zoom;
    }

    protected override void OnDpiChanged(DpiChangedEventArgs e)
    {
        base.OnDpiChanged(e); // Windows moves/resizes us to its suggested rectangle
        MinimumSize = SizeFromClientSize(LogicalToDeviceUnits(WINDOW_MIN));
        FitZoom();
    }

    protected override void OnResize(EventArgs e)
    {
        base.OnResize(e);
        FitZoom();
        if (IsUIVisible) PushState();
    }

    protected override void Dispose(bool disposing)
    {
        if (disposing) { settings.Flush(); watchdog.Dispose(); hook.Dispose(); sound.Dispose(); tray.Dispose(); }
        base.Dispose(disposing);
    }

    void ShowMain()
    {
        allowShow = true;
        Show();
        if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
        Activate();
    }

    void Quit()
    {
        quitting = true;
        settings.Flush();
        tray.Visible = false;
        Application.Exit();
    }

    /// Windows removes a low-level hook that ever answers too slowly, without telling anyone. If the system saw
    /// input that our hooks didn't, put them back (macOS re-enables its tap on tapDisabledByTimeout the same way).
    void CheckHooks()
    {
        var info = new Native.LASTINPUTINFO { cbSize = (uint)System.Runtime.InteropServices.Marshal.SizeOf<Native.LASTINPUTINFO>() };
        if (!Native.GetLastInputInfo(ref info) || unchecked(info.dwTime - hook.LastEventTick) < HOOK_SILENCE_GRACE_MS
            || (int)unchecked(info.dwTime - hook.LastEventTick) < 0) return;
        Log.Warn("input hooks went quiet, reinstalling");
        hook.Restart();
    }

    bool IsUIVisible => Visible && WindowState != FormWindowState.Minimized;
    bool IsQuietHere => front.CurrentId is { } id && settings.MutedApps.Contains(id);
    bool CanPlay(bool mouse) => settings.Enabled && (!mouse || settings.MouseEnabled) && !IsQuietHere;

    // ---------- input → sound ----------

    void KeyEvent(int code, bool isDown, bool echo)
    {
        if (isDown) keyCount++;
        if (isDown && echo) LearnKey(code);
        if (CanPlay(mouse: false) && !PlayKeyboardPack(code, isDown))
        {
            var r = settings.KeyboardProfile;
            var cls = Synth.KeyClassFor(code);
            int v = Synth.Variant(code);
            sound.Play(KeySoundKey(r, cls, isDown, v), (float)settings.KeyboardVolume, (float)settings.PitchWobble, Realism.KeyPan(code),
                       () => Synth.Key(r, cls, isDown, v));
        }
        if (echo && IsUIVisible) Js($"mech.key({code}, {(isDown ? "true" : "false")}, {keyCount})");
    }

    void MouseEvent(MouseButton button, bool isDown, bool echo)
    {
        if (isDown) clickCount++;
        PlayMouse(MouseSound.Click(button, isDown), $"{button}/{isDown}");
        if (echo && IsUIVisible) Js($"mech.mouse('{ButtonName(button)}', {(isDown ? "true" : "false")}, {clickCount})");
    }

    void ScrollEvent(int direction, bool echo)
    {
        PlayMouse(MouseSound.Scroll, "scroll");
        if (echo && IsUIVisible) Js($"mech.scroll({direction})");
    }

    void PlayMouse(MouseSound s, string key)
    {
        if (!CanPlay(mouse: true)) return;
        var r = settings.MouseProfile;
        int v = Random.Shared.Next(Synth.MOUSE_VARIANTS);
        if (PlayMousePack(s, v)) return;
        sound.Play(MouseSoundKey(r, key, v), (float)settings.MouseVolume, (float)settings.PitchWobble, Realism.MOUSE_PAN, () => Synth.Mouse(r, s, v));
    }

    /// Devices learn themselves: a key code seen for the first time is remembered and drawn on the desk.
    /// ponytail: Windows low-level hooks only report left/right/middle/X1/X2; gaming mice's extra buttons arrive
    /// as keys (F13–F20, macros) via the vendor software, so they show up here instead of as mouse buttons.
    void LearnKey(int code)
    {
        if (code is < 0 or > 127 || knownKeys.Count >= Settings.MAX_SEEN_KEYS || !knownKeys.Add(code)) return;
        settings.SetSeenKeys(knownKeys);
        if (IsUIVisible) PushState();
    }

    static string KeySoundKey(Recipe r, KeyClass cls, bool isDown, int v) => $"k/{r.Id}/{cls}/{isDown}/{v}";
    static string MouseSoundKey(Recipe r, string key, int v) => $"m/{r.Id}/{key}/{v}";

    /// Pre-render the selected voices off the UI thread (every key class × press/release × variant, every mouse sound).
    void WarmVoices()
    {
        var k = settings.KeyboardProfile;
        var m = settings.MouseProfile;
        string kbPack = $"p/{settings.KeyboardProfileId}/", mousePack = $"p/{settings.MouseProfileId}/";
        sound.Forget(key => (key.StartsWith("k/") && !key.StartsWith($"k/{k.Id}/")) || (key.StartsWith("m/") && !key.StartsWith($"m/{m.Id}/"))
                            || (key.StartsWith("p/") && !key.StartsWith(kbPack) && !key.StartsWith(mousePack))); // bounded memory
        bool[] downUp = [true, false];
        var keys = Enum.GetValues<KeyClass>().SelectMany(cls => downUp.SelectMany(down => Enumerable.Range(0, Synth.VARIANTS_PER_CLASS)
            .Select(v => (KeySoundKey(k, cls, down, v), (Func<float[]>)(() => Synth.Key(k, cls, down, v))))));
        var clicks = Enum.GetValues<MouseButton>().SelectMany(b => downUp.SelectMany(down => Enumerable.Range(0, Synth.MOUSE_VARIANTS)
            .Select(v => (MouseSoundKey(m, $"{b}/{down}", v), (Func<float[]>)(() => Synth.Mouse(m, MouseSound.Click(b, down), v))))));
        var scrolls = Enumerable.Range(0, Synth.MOUSE_VARIANTS).Select(v => (MouseSoundKey(m, "scroll", v), (Func<float[]>)(() => Synth.Mouse(m, MouseSound.Scroll, v))));
        sound.Warm(keys.Concat(clicks).Concat(scrolls).ToArray());
    }

    static string ButtonName(MouseButton b) => b.ToString().ToLowerInvariant();
    static MouseButton? ParseButton(string? s) => Enum.TryParse<MouseButton>(s, ignoreCase: true, out var b) && s == ButtonName(b) ? b : null;

    // ---------- tray ----------

    void BuildTray()
    {
        tray.Icon = Icon;
        tray.Text = "MechForAll";
        tray.ContextMenuStrip = new ContextMenuStrip();
        tray.ContextMenuStrip.Opening += (_, _) => RebuildTrayMenu();
        tray.MouseClick += (_, e) => { if (e.Button == MouseButtons.Left) ShowMain(); };
        RebuildTrayMenu();
        tray.Visible = true;
    }

    void RebuildTrayMenu()
    {
        var m = tray.ContextMenuStrip!;
        m.Items.Clear();
        ToolStripMenuItem Item(string text, bool on, Action act) => new(text, null, (_, _) => act()) { Checked = on };
        m.Items.Add(new ToolStripMenuItem("Sounds On", null, (_, _) => ToggleSounds()) { Checked = settings.Enabled, ShortcutKeyDisplayString = "Ctrl+Alt+M" });
        m.Items.Add(VolumeSlider());
        m.Items.Add(Item("Mouse Sounds", settings.MouseEnabled, () => { settings.MouseEnabled = !settings.MouseEnabled; PushState(); }));
        m.Items.Add(Item("Tricks On", settings.TricksEnabled, () => { settings.TricksEnabled = !settings.TricksEnabled; ConfigureTricks(); PushState(); }));
        if (front.LastOther is { } app)
            m.Items.Add(Item($"Mute in {app.Name}", settings.MutedApps.Contains(app.Id), () =>
            {
                settings.SetApp(app.Id, !settings.MutedApps.Contains(app.Id));
                PushState();
                PushApps();
            }));
        m.Items.Add(new ToolStripSeparator());
        m.Items.Add(Submenu("Keyboard", Recipes.KEYBOARD.Select(r => (r.Id, r.Name)).Concat(packs.Profiles("keyboard")), settings.KeyboardProfileId,
                            id => settings.SetKeyboardProfile(id, CustomIds("keyboard"))));
        m.Items.Add(Submenu("Mouse", Recipes.MOUSE.Select(r => (r.Id, r.Name)).Concat(packs.Profiles("mouse")), settings.MouseProfileId,
                            id => settings.SetMouseProfile(id, CustomIds("mouse"))));
        m.Items.Add(Item("Meme Deck", settings.DeckEnabled, () => { settings.DeckEnabled = !settings.DeckEnabled; PushState(); }));
        m.Items.Add(new ToolStripSeparator());
        m.Items.Add(Item("Start at Login", LoginItem.IsOn, () => { SetLaunchAtLogin(!LoginItem.IsOn); PushState(); }));
        m.Items.Add(Item("Open MechForAll…", false, ShowMain));
        m.Items.Add(Item("Quit", false, Quit));
    }

    /// Keyboard volume right in the tray menu, so quick changes never need the window.
    ToolStripControlHost VolumeSlider()
    {
        var slider = new TrackBar
        {
            Minimum = 0, Maximum = PERCENT, TickStyle = TickStyle.None, AutoSize = false, Width = TRAY_SLIDER_WIDTH,
            Value = (int)Math.Round(settings.KeyboardVolume * PERCENT), AccessibleName = "Keyboard volume",
        };
        slider.ValueChanged += (_, _) => settings.KeyboardVolume = (double)slider.Value / PERCENT; // Save is debounced
        slider.MouseUp += (_, _) => { if (IsUIVisible) PushState(); };
        return new ToolStripControlHost(slider) { ToolTipText = "Keyboard volume" };
    }

    /// Tray, a trick or Ctrl+Alt+M. Shows a deck card so there's feedback with the window closed.
    void ToggleSounds()
    {
        settings.Enabled = !settings.Enabled;
        deck.Show(settings.Enabled ? "sounds on ✦" : "shh… sounds off", null);
        PushState();
    }

    void SetLaunchAtLogin(bool on)
    {
        if (!LoginItem.Set(on)) Toast("error", "Windows didn't let me change Start at Login.");
    }

    ToolStripMenuItem Submenu(string title, IEnumerable<(string Id, string Name)> profiles, string selected, Action<string> pick)
    {
        var parent = new ToolStripMenuItem(title);
        foreach (var (id, name) in profiles)
            parent.DropDownItems.Add(new ToolStripMenuItem(name, null, (_, _) => { pick(id); PushState(); }) { Checked = id == selected });
        return parent;
    }

    static void OpenUrl(string url)
    {
        try { System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(url) { UseShellExecute = true })?.Dispose(); }
        catch (Exception e) { Log.Warn($"couldn't open {url}: {e.Message}"); }
    }

    static void OpenPortfolio() => OpenUrl(PORTFOLIO_URL);
}
