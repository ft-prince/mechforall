// Start at Login: the per-user Run key (no admin, no scheduled task). `--hidden` keeps the window closed.
using Microsoft.Win32;

namespace MechForAll;

static class LoginItem
{
    const string RUN_KEY = @"Software\Microsoft\Windows\CurrentVersion\Run";
    const string VALUE = "MechForAll";

    static string Command => $"\"{Environment.ProcessPath}\" --hidden";

    public static bool IsOn
    {
        get
        {
            using var key = Registry.CurrentUser.OpenSubKey(RUN_KEY);
            return key?.GetValue(VALUE) is string;
        }
    }

    /// Returns false (and logs) when the registry refuses; the UI shows a toast.
    public static bool Set(bool on)
    {
        try
        {
            using var key = Registry.CurrentUser.CreateSubKey(RUN_KEY, writable: true);
            if (on) key.SetValue(VALUE, Command); // rewritten each time, so a moved exe gets fixed by toggling
            else key.DeleteValue(VALUE, throwOnMissingValue: false);
            return true;
        }
        catch (Exception e) when (e is UnauthorizedAccessException or System.Security.SecurityException or IOException)
        {
            Log.Warn($"login item {(on ? "on" : "off")} failed: {e.Message}");
            return false;
        }
    }
}
