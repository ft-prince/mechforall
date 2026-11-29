// Tracks the foreground app so sounds can stay quiet in apps the user muted (Zoom, games, …).
// Apps are identified by exe name ("zoom.exe"), Windows' closest thing to a macOS bundle id.
using System.Diagnostics;
using System.Drawing.Imaging;
using static MechForAll.Native;

namespace MechForAll;

sealed class FrontApp
{
    const int ICON_SIZE = 32;
    static readonly string SELF = Path.GetFileName(Environment.ProcessPath ?? "MechForAll.exe").ToLowerInvariant();

    public Action? OnChange;
    public string? CurrentId { get; private set; }                    // actual foreground, may be MechForAll itself
    public (string Id, string Name)? LastOther { get; private set; }  // last foreground app that isn't us
    readonly WinEventProc proc;                                       // kept alive for Windows

    public FrontApp()
    {
        proc = (_, _, hwnd, _, _, _, _) => { Update(hwnd); OnChange?.Invoke(); };
        SetWinEventHook(EVENT_SYSTEM_FOREGROUND, EVENT_SYSTEM_FOREGROUND, 0, proc, 0, 0, WINEVENT_OUTOFCONTEXT);
        Update(GetForegroundWindow());
    }

    void Update(nint hwnd)
    {
        if (Describe(hwnd) is not { } app) return;
        CurrentId = app.Id;
        if (app.Id != SELF) LastOther = app;
    }

    static (string Id, string Name)? Describe(nint hwnd)
    {
        if (hwnd == 0) return null;
        GetWindowThreadProcessId(hwnd, out uint pid);
        try
        {
            using var p = Process.GetProcessById((int)pid);
            return (p.ProcessName.ToLowerInvariant() + ".exe", FriendlyName(p));
        }
        catch (Exception e) when (e is ArgumentException or InvalidOperationException) { return null; } // exited meanwhile
    }

    static string FriendlyName(Process p)
    {
        try { return p.MainModule?.FileVersionInfo.FileDescription is { Length: > 0 } d ? d : p.ProcessName; }
        catch (Exception) { return p.ProcessName; } // admin/system processes refuse MainModule
    }

    /// Running windowed apps (minus us) + muted apps that aren't running, sorted by name.
    public static List<Dictionary<string, object>> AppList(ISet<string> muted)
    {
        var rows = new List<Dictionary<string, object>>();
        var seen = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
        foreach (var p in Process.GetProcesses())
        {
            using (p)
            {
                if (p.MainWindowHandle == 0) continue;
                var id = p.ProcessName.ToLowerInvariant() + ".exe";
                if (id == SELF || !Settings.IsValidAppId(id) || !seen.Add(id)) continue;
                rows.Add(new() { ["bundleId"] = id, ["name"] = FriendlyName(p), ["icon"] = IconDataUrl(p), ["muted"] = muted.Contains(id) });
            }
        }
        rows.AddRange(muted.Where(m => !seen.Contains(m)).Select(m => new Dictionary<string, object> { ["bundleId"] = m, ["name"] = m, ["icon"] = "", ["muted"] = true }));
        return rows.OrderBy(r => (string)r["name"], StringComparer.CurrentCultureIgnoreCase).ToList();
    }

    static string IconDataUrl(Process p)
    {
        try
        {
            if (p.MainModule?.FileName is not { } path) return "";
            using var icon = Icon.ExtractAssociatedIcon(path);
            return icon is null ? "" : ImageDataUrl(icon.ToBitmap(), ICON_SIZE);
        }
        catch (Exception) { return ""; } // no access to that process: show no icon
    }

    /// Square PNG data URL, image aspect-fit inside (transparent edges).
    public static string ImageDataUrl(Image? image, int size)
    {
        if (image is null || image.Width == 0 || image.Height == 0) return "";
        using var bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
            float scale = Math.Min((float)size / image.Width, (float)size / image.Height);
            float w = image.Width * scale, h = image.Height * scale;
            g.DrawImage(image, (size - w) / 2, (size - h) / 2, w, h);
        }
        using var ms = new MemoryStream();
        bmp.Save(ms, ImageFormat.Png);
        return "data:image/png;base64," + Convert.ToBase64String(ms.ToArray());
    }
}
