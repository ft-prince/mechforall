// MechForAll for Windows: entry point. One instance at a time; `--selftest` checks the core and exits.
namespace MechForAll;

static class Program
{
    const string INSTANCE_MUTEX = @"Local\MechForAll.SingleInstance";

    [STAThread]
    static int Main(string[] args)
    {
        if (args.Contains("--selftest"))
        {
            try { Console.WriteLine(SelfTest.Run()); return 0; }
            catch (InvalidOperationException e) { Console.Error.WriteLine(e.Message); return 1; }
        }
        using var mutex = new Mutex(true, INSTANCE_MUTEX, out bool isFirst);
        if (!isFirst) return 0; // ponytail: second launch just exits; bring-to-front via IPC if users ask
        Log.Info($"MechForAll {Application.ProductVersion} starting on {Environment.OSVersion}");
        Application.SetHighDpiMode(HighDpiMode.PerMonitorV2);
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        SynchronizationContext.SetSynchronizationContext(new WindowsFormsSynchronizationContext()); // before any Post-based component is built
        Application.ThreadException += (_, e) => Log.Warn("ui thread: " + e.Exception);
        Application.Run(new MainForm(startHidden: args.Contains("--hidden")));
        return 0;
    }
}
