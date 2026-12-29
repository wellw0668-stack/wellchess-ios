using System;
using System.Collections;
using System.Collections.Generic;
using System.Drawing;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace WellChess
{
    /// <summary>
    /// Runs Stockfish (WASM, single-threaded: the build the strength model was calibrated with) in a small web view of its own.
    /// Commands go in through Send; engine output comes back in batches through Lines.
    /// </summary>
    internal sealed class EngineHost
    {
        private const string Host = "engine.wellchess.example"; // .example never resolves on the internet; the folder is mapped to it below
        private const string PageUrl = "https://" + Host + "/engine.html";

        public readonly WebView2 View = new WebView2();
        public event Action<string[]> Lines;
        public event Action<string, string> Status;

        private readonly List<string> pending = new List<string>();
        private bool loaded, suspended;

        public EngineHost()
        {
            // Stays visible under the page: Chromium slows the timers of hidden views down.
            View.Bounds = new Rectangle(0, 0, 2, 2);
            View.TabStop = false;
        }

        public async Task Start(CoreWebView2Environment environment, string folder)
        {
            await View.EnsureCoreWebView2Async(environment);
            CoreWebView2 core = View.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.SetVirtualHostNameToFolderMapping(Host, folder, CoreWebView2HostResourceAccessKind.DenyCors);
            core.WebMessageReceived += OnMessage;
            core.ProcessFailed += OnProcessFailed;
            core.Navigate(PageUrl);
        }

        public void Send(string command)
        {
            if (suspended) return;
            if (!loaded) { pending.Add(command); return; }
            Run("WCE.send(" + Json.Serializer.Serialize(command) + ")");
        }

        /// <summary>Loads the engine again. Commands sent meanwhile are dropped: the page repeats its UCI handshake once the engine reports "loaded".</summary>
        public async void Restart(int pauseMs)
        {
            if (suspended || View.CoreWebView2 == null) return;
            suspended = true;
            loaded = false;
            pending.Clear();
            Report("suspended", "");
            View.CoreWebView2.Navigate("about:blank");
            await Task.Delay(pauseMs);
            suspended = false;
            if (!View.IsDisposed) View.CoreWebView2.Navigate(PageUrl);
        }

        private async void Run(string script)
        {
            try { await View.CoreWebView2.ExecuteScriptAsync(script); }
            catch (InvalidOperationException) { /* the view is closing or its process has just ended */ }
        }

        private void OnMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!e.Source.StartsWith("https://" + Host + "/", StringComparison.OrdinalIgnoreCase)) return;
            object body = Json.Serializer.DeserializeObject(e.WebMessageAsJson);
            var list = body as object[];
            if (list != null)
            {
                var lines = new List<string>();
                foreach (object line in list) if (line is string) lines.Add((string)line);
                if (Lines != null) Lines(lines.ToArray());
                return;
            }
            var status = body as IDictionary<string, object>;
            object kind, detail;
            if (status == null || !status.TryGetValue("status", out kind) || !(kind is string)) return;
            status.TryGetValue("detail", out detail);
            if ((string)kind == "loaded")
            {
                loaded = true;
                string[] queued = pending.ToArray();
                pending.Clear();
                foreach (string command in queued) Send(command);
            }
            Report((string)kind, detail as string ?? "");
        }

        private void OnProcessFailed(object sender, CoreWebView2ProcessFailedEventArgs e)
        {
            if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited) return;
            loaded = false;
            Report("restarted", "engine process ended");
            if (!suspended) View.CoreWebView2.Navigate(PageUrl);
        }

        private void Report(string kind, string detail) { if (Status != null) Status(kind, detail); }
    }
}
