using System;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;

namespace WellChess
{
    /// <summary>Command line: --data DIR keeps the profile somewhere else, --url URL opens a local test page (127.0.0.1 only).</summary>
    internal static class Program
    {
        private const string RuntimePage = "https://developer.microsoft.com/microsoft-edge/webview2/";

        [DllImport("user32.dll")] private static extern bool SetForegroundWindow(IntPtr window);
        [DllImport("user32.dll")] private static extern bool ShowWindow(IntPtr window, int command);
        [DllImport("user32.dll")] private static extern bool IsIconic(IntPtr window);
        private const int SwRestore = 9;

        [STAThread]
        private static void Main(string[] args)
        {
            string data = Option(args, "--data") ?? DefaultDataFolder();
            string url = Option(args, "--url");
            Uri test;
            if (url != null && !(Uri.TryCreate(url, UriKind.Absolute, out test) && test.Host == "127.0.0.1")) url = null;
            data = Path.GetFullPath(data);

            // Two copies on one profile would overwrite each other's state file.
            bool first;
            using (new Mutex(true, "Chess-" + StableHash(data.ToLowerInvariant()), out first))
            {
                if (!first) { ShowRunningCopy(); return; }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                if (!RuntimeInstalled())
                {
                    if (MessageBox.Show("This program needs the Microsoft Edge WebView2 Runtime, which is missing on this computer. Open its download page?",
                        Sites.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Warning) == DialogResult.Yes) OpenInBrowser(RuntimePage);
                    return;
                }
                string web = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "web");
                if (!File.Exists(Path.Combine(web, "wellchess.js")) || !File.Exists(Path.Combine(web, "engine", "engine.html")))
                {
                    MessageBox.Show("The \"web\" folder next to the program is missing or incomplete. Unpack the whole archive.", Sites.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                    return;
                }
                Directory.CreateDirectory(data);
                Application.Run(new MainForm(web, data, url));
            }
        }

        /// <summary>%LOCALAPPDATA%\Chess. A profile left by an older build under the former name is carried
        /// over once, so the settings, the games and the engine cache survive the rename.</summary>
        private static string DefaultDataFolder()
        {
            string local = Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData);
            string folder = Path.Combine(local, "Chess");
            string older = Path.Combine(local, "WellChess");
            if (!Directory.Exists(folder) && Directory.Exists(older))
            {
                try { Directory.Move(older, folder); }
                catch (IOException) { return older; }          // in use by a copy that is still running
                catch (UnauthorizedAccessException) { return older; }
            }
            return folder;
        }

        private static string Option(string[] args, string name)
        {
            int i = Array.IndexOf(args, name);
            return i >= 0 && i + 1 < args.Length ? args[i + 1] : null;
        }

        private static bool RuntimeInstalled()
        {
            try { return !string.IsNullOrEmpty(CoreWebView2Environment.GetAvailableBrowserVersionString()); }
            catch (WebView2RuntimeNotFoundException) { return false; }
        }

        /// <summary>string.GetHashCode may differ between processes; this one does not (FNV-1a).</summary>
        private static string StableHash(string text)
        {
            uint hash = 2166136261;
            foreach (char c in text) hash = unchecked((hash ^ c) * 16777619);
            return hash.ToString("x8");
        }

        private static void ShowRunningCopy()
        {
            using (Process me = Process.GetCurrentProcess())
                foreach (Process other in Process.GetProcessesByName(me.ProcessName))
                    using (other)
                    {
                        if (other.Id == me.Id || other.MainWindowHandle == IntPtr.Zero) continue;
                        if (IsIconic(other.MainWindowHandle)) ShowWindow(other.MainWindowHandle, SwRestore);
                        SetForegroundWindow(other.MainWindowHandle);
                        return;
                    }
        }

        /// <summary>Only web links: any other scheme could start a program.</summary>
        internal static void OpenInBrowser(string url)
        {
            Uri uri;
            if (!Uri.TryCreate(url, UriKind.Absolute, out uri) || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp)) return;
            try { using (Process.Start(new ProcessStartInfo(uri.AbsoluteUri) { UseShellExecute = true })) { } }
            catch (System.ComponentModel.Win32Exception) { /* no default browser */ }
        }
    }
}
