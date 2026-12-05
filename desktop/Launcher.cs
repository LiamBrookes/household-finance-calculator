using System;
using System.Diagnostics;
using System.IO;
using System.Reflection;
using System.Threading;
using System.Windows.Forms;

[assembly: AssemblyTitle("Household Finance Calculator")]
[assembly: AssemblyProduct("Household Finance Calculator")]
[assembly: AssemblyVersion("1.3.0.0")]

internal static class Launcher
{
    [STAThread]
    private static int Main()
    {
        try
        {
            string home = Path.Combine(Environment.GetFolderPath(
                Environment.SpecialFolder.LocalApplicationData), "Household Finance Calculator");
            Directory.CreateDirectory(home);
            using (var gate = new Mutex(false, @"Local\HouseholdFinanceCalculator.Extract"))
            {
                try { gate.WaitOne(); }
                catch (AbandonedMutexException) { /* Recover interrupted extraction. */ }
                try
                {
                    foreach (string name in Assembly.GetExecutingAssembly().GetManifestResourceNames())
                        InstallResource(home, name);
                }
                finally { gate.ReleaseMutex(); }
            }

            string url = new Uri(Path.Combine(home, "index.html")).AbsoluteUri;
            string[] roots = {
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),
                Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),
                Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData)
            };
            foreach (string root in roots)
            {
                string edge = Path.Combine(root, @"Microsoft\Edge\Application\msedge.exe");
                if (!File.Exists(edge)) continue;
                Process.Start(new ProcessStartInfo(edge, "--app=\"" + url + "\"") { UseShellExecute = false });
                return 0;
            }
            Process.Start(new ProcessStartInfo(url) { UseShellExecute = true });
            return 0;
        }
        catch (Exception error)
        {
            MessageBox.Show(error.Message, "Household Finance Calculator", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    private static void InstallResource(string home, string name)
    {
        string destination = Path.Combine(home, name);
        string temporary = destination + ".new";
        using (Stream source = Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using (Stream output = File.Create(temporary))
            source.CopyTo(output);
        if (File.Exists(destination)) File.Replace(temporary, destination, null);
        else File.Move(temporary, destination);
    }
}
