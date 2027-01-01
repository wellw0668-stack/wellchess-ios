using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace WellChess
{
    /// <summary>chess.com in a WebView2 with the WellChess script, the same one the iOS app injects. Hints only: nothing here moves a piece.</summary>
    internal sealed class MainForm : Form
    {
        private const int MaxCommand = 4096;
        // Chromium slows down pages it believes are hidden; the engine view is covered by the page on purpose.
        private const string BrowserArguments = "--disable-background-timer-throttling --disable-renderer-backgrounding --disable-backgrounding-occluded-windows";
        private const string TestArguments = " --remote-debugging-port=9333"; // local test page only
        private static readonly Color Back = Color.FromArgb(8, 8, 10);
        private static readonly string[] PageLogKinds = { "engine-ready", "engine-timeout" };

        [DllImport("dwmapi.dll")] private static extern int DwmSetWindowAttribute(IntPtr window, int attribute, ref int value, int size);
        [DllImport("kernel32.dll")] private static extern uint SetThreadExecutionState(uint state);
        private const int DarkTitleBar = 20;             // DWMWA_USE_IMMERSIVE_DARK_MODE
        private const int WmEraseBackground = 0x0014;
        private const uint StateContinuous = 0x80000000; // ES_CONTINUOUS
        private const uint DisplayRequired = 0x00000002; // ES_DISPLAY_REQUIRED

        private readonly string web, dataFolder, testUrl;
        private readonly AppState state;
        private readonly WebView2 page = new WebView2();
        private readonly EngineHost engine = new EngineHost();
        private readonly CaptureMirror mirror;
        private CoreWebView2Environment environment;
        private string scriptId;
        private bool engineLoadedOnce, fullScreen, asking;
        private bool ghostAvailable = true;
        private SurfaceWindow arrowsWindow, panelWindow;
        private FormWindowState beforeFullScreen;

        public MainForm(string web, string dataFolder, string testUrl)
        {
            this.web = web;
            this.dataFolder = dataFolder;
            this.testUrl = testUrl;
            state = AppState.Load(dataFolder);

            AutoScaleMode = AutoScaleMode.Dpi;
            // One name, which never changes: a recorder set to capture this window keeps finding it, and
            // a page title would tell anyone reading the window list which page is open.
            Text = Sites.Title;
            mirror = new CaptureMirror(this);
            BackColor = Back;
            MinimumSize = new Size(420, 480);
            Icon = Icon.ExtractAssociatedIcon(Assembly.GetExecutingAssembly().Location);
            PlaceWindow();

            page.Dock = DockStyle.Fill;
            page.DefaultBackgroundColor = Back;
            page.KeyDown += (s, e) => { if (e.KeyCode == Keys.F11) { SetFullScreen(!fullScreen); e.Handled = true; } };
            Controls.Add(page);
            Controls.Add(engine.View); // added later, so below the page
            engine.Lines += lines => CallPage("__wellchessEngineLines", (object)lines); // one argument: string[] would become the whole params array
            engine.Status += OnEngineStatus;

            // The surface window is a separate top-level window: it has to be moved, resized and hidden by hand.
            LocationChanged += (s, e) => FollowWithSurface();
            SizeChanged += (s, e) => FollowWithSurface();
            Resize += (s, e) => UpdateSurface();
            Activated += (s, e) => UpdateSurface();
            Deactivate += (s, e) => UpdateSurface();
        }

        private IEnumerable<SurfaceWindow> Surfaces
        {
            get
            {
                if (arrowsWindow != null && !arrowsWindow.IsDisposed) yield return arrowsWindow;
                if (panelWindow != null && !panelWindow.IsDisposed) yield return panelWindow;
            }
        }

        private void FollowWithSurface() { foreach (SurfaceWindow w in Surfaces) w.Follow(); }

        /// <summary>Hidden while another program is in front or the window is minimized, so it does not float over them.</summary>
        private void UpdateSurface()
        {
            if (arrowsWindow == null || !IsHandleCreated) return;
            BeginInvoke((Action)(() =>
            {
                bool ours = Form.ActiveForm != null; // null while another application has the focus
                bool show = ours && WindowState != FormWindowState.Minimized;
                foreach (SurfaceWindow w in Surfaces)
                {
                    w.Visible = show;
                    if (show) w.Follow();
                }
            }));
        }

        private void PlaceWindow()
        {
            Rectangle saved = state.Bounds;
            // A monitor may have been unplugged since the last launch.
            bool visible = saved.Width >= MinimumSize.Width && saved.Height >= MinimumSize.Height &&
                Screen.AllScreens.Any(s => { Rectangle r = Rectangle.Intersect(s.WorkingArea, saved); return r.Width > 100 && r.Height > 100; });
            if (visible) { StartPosition = FormStartPosition.Manual; Bounds = saved; }
            else
            {
                Rectangle area = Screen.PrimaryScreen.WorkingArea;
                StartPosition = FormStartPosition.CenterScreen;
                Size = new Size(Math.Min(1440, area.Width * 9 / 10), Math.Min(960, area.Height * 9 / 10));
            }
            if (state.Maximized) WindowState = FormWindowState.Maximized;
        }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            int on = 1;
            DwmSetWindowAttribute(Handle, DarkTitleBar, ref on, sizeof(int));
        }

        /// <summary>Turns the surface window on or off. On means WellChess draws in a window of its own that
        /// WDA_EXCLUDEFROMCAPTURE keeps out of OBS, Game Bar, Teams and the Snipping Tool, while chess.com
        /// stays in this window and is recorded as usual. A camera in front of the screen and a capture card
        /// on the cable see everything either way. The page is loaded again because it decides at start-up
        /// whether to draw its own panel or to send it to the surface.</summary>
        private async void SetGhost(bool on)
        {
            if (on && arrowsWindow == null)
            {
                await OpenSurface();
                if (arrowsWindow == null) on = false;
            }
            else if (!on) CloseSurface();
            state.Ghost = on;
            UpdateSurface();
            await AddScript();
            Log("ghost", on ? "on" : "off");
            page.CoreWebView2.Reload();
        }

        /// <summary>Two windows: the arrows lie over the whole board and let every click through, the panel
        /// takes clicks on itself. Both are left out of screen captures; neither is a child of this window,
        /// because WDA_EXCLUDEFROMCAPTURE applies to top-level windows only.</summary>
        private async Task OpenSurface()
        {
            arrowsWindow = new SurfaceWindow(this, "arrows") { Folder = web };
            panelWindow = new SurfaceWindow(this, "panel") { Folder = web };
            foreach (SurfaceWindow w in Surfaces)
            {
                w.Message += OnSurfaceMessage;
                w.Show(this);
            }
            await arrowsWindow.Start(environment);
            await panelWindow.Start(environment);
            if (arrowsWindow.Excluded && panelWindow.Excluded) return;
            ghostAvailable = false;
            CloseSurface();
            Log("ghost-failed", "the system refused to leave the window out of captures");
        }

        private void CloseSurface()
        {
            foreach (SurfaceWindow w in Surfaces)
            {
                w.Message -= OnSurfaceMessage;
                w.Close();
                w.Dispose();
            }
            arrowsWindow = null;
            panelWindow = null;
        }

        /// <summary>{to: 'wcPage'} goes to chess.com, {to: 'wcNative'} is a command for the program.</summary>
        private void OnSurfaceMessage(string to, string body)
        {
            if (to == "wcPage")
            {
                CallPageRaw("if (window.__wellchessPage) window.__wellchessPage(" + body + ")");
                return;
            }
            if (to != "wcNative") return;
            var command = Json.Serializer.DeserializeObject(body) as IDictionary<string, object>;
            if (command != null) OnNativeCommand(command);
        }

        protected override async void OnShown(EventArgs e)
        {
            base.OnShown(e);
            try { await Start(); }
            catch (Exception error)
            {
                if (IsDisposed) return;
                MessageBox.Show(this, "The program could not start: " + error.Message, Sites.Title, MessageBoxButtons.OK, MessageBoxIcon.Error);
                Close();
            }
        }

        private async Task Start()
        {
            var options = new CoreWebView2EnvironmentOptions(BrowserArguments + (testUrl == null ? "" : TestArguments));
            environment = await CoreWebView2Environment.CreateAsync(null, Path.Combine(dataFolder, "profile"), options);
            await page.EnsureCoreWebView2Async(environment);
            CoreWebView2 core = page.CoreWebView2;
            core.Settings.IsStatusBarEnabled = false;
            core.WebMessageReceived += OnPageMessage;
            core.ContentLoading += (s, e) => { engine.Send("stop"); Log("load", Sites.Short(core.Source)); }; // a new page replaces the script that was waiting for the search
            core.NavigationStarting += OnNavigationStarting;
            core.NavigationCompleted += (s, e) =>
            {
                // OperationCanceled: one navigation replaced another.
                if (!e.IsSuccess && e.WebErrorStatus != CoreWebView2WebErrorStatus.OperationCanceled && e.WebErrorStatus != CoreWebView2WebErrorStatus.Unknown) Log("load-failed", e.WebErrorStatus.ToString());
            };
            core.NewWindowRequested += OnNewWindow;
            core.ProcessFailed += OnProcessFailed;
            core.ContainsFullScreenElementChanged += (s, e) => SetFullScreen(core.ContainsFullScreenElement);
            foreach (string host in Sites.Ads)
                foreach (string pattern in new[] { "*://" + host + "/*", "*://*." + host + "/*" })
                    core.AddWebResourceRequestedFilter(pattern, CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (s, e) => { if (state.AdBlock) e.Response = environment.CreateWebResourceResponse(null, 403, "Blocked", ""); };
            await AddScript();

            if (state.Ghost)
            {
                await OpenSurface();
                if (arrowsWindow == null)
                {
                    state.Ghost = false;
                    await AddScript();
                }
            }

            Log("launch", Application.ProductVersion);
            await engine.Start(environment, Path.Combine(web, "engine"));
            core.Navigate(testUrl ?? Sites.Start);
            page.Focus();
            mirror.Start();
        }

        /// <summary>The script runs in the top frame of chess.com only, not in its frames or on the sign-in pages.</summary>
        private async Task AddScript()
        {
            string allowed = testUrl == null ? "/(^|\\.)chess\\.com$/.test(location.hostname)" : "location.hostname === '127.0.0.1'";
            string script = File.ReadAllText(Path.Combine(web, "wellchess.js"));
            if (scriptId != null)
            {
                page.CoreWebView2.RemoveScriptToExecuteOnDocumentCreated(scriptId);
                scriptId = null;
            }
            string flag = "window.__wellchessGhost = " + (state.Ghost ? "true" : "false") + ";\n";
            scriptId = await page.CoreWebView2.AddScriptToExecuteOnDocumentCreatedAsync("if (window === window.top && " + allowed + ") {\n" + flag + script + "\n}");
        }

        // Bridge

        private bool FromPage(string source)
        {
            return testUrl == null ? Sites.IsChess(source) : source.StartsWith(new Uri(testUrl).GetLeftPart(UriPartial.Authority) + "/", StringComparison.OrdinalIgnoreCase);
        }

        /// <summary>{to: 'wcEngine', body: UCI command} or {to: 'wcNative', body: {cmd, ...}} from src/native.js.</summary>
        private void OnPageMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!FromPage(e.Source) || e.WebMessageAsJson.Length > 2 * MaxCommand) return;
            var message = Json.Serializer.DeserializeObject(e.WebMessageAsJson) as IDictionary<string, object>;
            object to, body;
            if (message == null || !message.TryGetValue("to", out to) || !message.TryGetValue("body", out body)) return;
            if (to as string == "wcEngine")
            {
                var command = body as string;
                if (command != null && command.Length <= MaxCommand && command.IndexOfAny(new[] { '\n', '\r' }) < 0) engine.Send(command);
            }
            else if (to as string == "wcSurface")
            {
                string json = Json.Serializer.Serialize(body);
                foreach (SurfaceWindow w in Surfaces) w.Deliver(json);
            }
            else if (to as string == "wcNative" && body is IDictionary<string, object>) OnNativeCommand((IDictionary<string, object>)body);
        }

        private void OnNativeCommand(IDictionary<string, object> body)
        {
            Func<string, object> get = key => { object value; return body.TryGetValue(key, out value) ? value : null; };
            switch (get("cmd") as string)
            {
                case "reload": Log("reload", "panel button"); page.CoreWebView2.Reload(); break;
                case "board": KeepDisplayOn(get("on") as bool? ?? false); break;
                case "restartEngine": engine.Restart(500); break;
                case "adblock":
                    state.AdBlock = get("on") as bool? ?? true;
                    Log("adblock", state.AdBlock ? "on" : "off");
                    page.CoreWebView2.Reload();
                    break;
                case "ghost": SetGhost(ghostAvailable && (get("on") as bool? ?? false)); break;
                case "rects":
                    if (panelWindow != null) panelWindow.SetShapes(get("rects") as object[]);
                    break;
                case "clearLog": state.Events.Clear(); state.Save(); PushLog(); break;
                case "hello": PushLog(); break;
                case "log":
                    // Only known kinds, so a page cannot fill the log with arbitrary text.
                    var kind = get("kind") as string;
                    if (PageLogKinds.Contains(kind)) Log(kind, get("detail") as string);
                    break;
            }
        }

        private void OnEngineStatus(string kind, string detail)
        {
            switch (kind)
            {
                case "loaded":
                    // A second load means the engine started again: the page has to repeat its UCI handshake.
                    if (engineLoadedOnce) CallPage("__wellchessEngineReset");
                    engineLoadedOnce = true;
                    break;
                case "error": Log("engine-error", detail); break;
                case "restarted": Log("engine-killed", ""); break;
                case "suspended": Log("engine-paused", ""); break;
                case "probe": Log("engine-probe", detail); break;
            }
        }

        private void Log(string kind, string detail)
        {
            state.Log(kind, detail);
            state.Save();
            PushLog();
        }

        private void PushLog()
        {
            var appState = new Dictionary<string, object> {
                { "adblock", state.AdBlock }, { "ghost", state.Ghost }, { "ghostAvailable", ghostAvailable } };
            CallPage("__wellchessNativeLog", state.Events, appState);
            if (panelWindow == null) return;
            string args = Json.Serializer.Serialize(state.Events) + "," + Json.Serializer.Serialize(appState);
            CallSurface("if (window.__wellchessNativeLog) window.__wellchessNativeLog(" + args + ")");
        }

        private async void CallSurface(string script)
        {
            if (panelWindow == null || panelWindow.IsDisposed) return;
            try { await panelWindow.Run(script); }
            catch (InvalidOperationException) { /* the view is closing or its process has just ended */ }
        }

        /// <summary>Runs a line of JavaScript in the page, built by the caller.</summary>
        private async void CallPageRaw(string script)
        {
            if (page.IsDisposed || page.CoreWebView2 == null) return;
            try { await page.CoreWebView2.ExecuteScriptAsync(script); }
            catch (InvalidOperationException) { /* the view is closing or its process has just ended */ }
        }

        private async void CallPage(string function, params object[] args)
        {
            if (page.IsDisposed || page.CoreWebView2 == null) return;
            string list = string.Join(",", args.Select(a => Json.Serializer.Serialize(a)));
            try { await page.CoreWebView2.ExecuteScriptAsync("if (window." + function + ") window." + function + "(" + list + ")"); }
            catch (InvalidOperationException) { /* the view is closing or its process has just ended */ }
        }

        /// <summary>Thinking over a move involves no input, so Windows would switch the display off.</summary>
        private static void KeepDisplayOn(bool on) { SetThreadExecutionState(on ? StateContinuous | DisplayRequired : StateContinuous); }

        // Navigation

        private void OnNavigationStarting(object sender, CoreWebView2NavigationStartingEventArgs e)
        {
            if (testUrl != null || !Sites.IsWeb(e.Uri) || Sites.IsChess(e.Uri) || Sites.IsSignIn(e.Uri)) return;
            if (!e.IsUserInitiated || e.IsRedirected) return;
            e.Cancel = true;
            Program.OpenInBrowser(e.Uri);
        }

        /// <summary>Sign-in windows open as they are; other new windows of the site replace the page, foreign links go to the browser.</summary>
        private void OnNewWindow(object sender, CoreWebView2NewWindowRequestedEventArgs e)
        {
            if (Sites.IsSignIn(e.Uri) || !Sites.IsWeb(e.Uri)) return;
            e.Handled = true;
            Log("popup", Sites.Short(e.Uri));
            if (Sites.IsChess(e.Uri)) page.CoreWebView2.Navigate(e.Uri);
            else if (e.IsUserInitiated) Program.OpenInBrowser(e.Uri);
        }

        /// <summary>Reloads once; if the page keeps crashing, the user decides, also to run it without the script to see whether it is involved.</summary>
        private void OnProcessFailed(object sender, CoreWebView2ProcessFailedEventArgs e)
        {
            if (e.ProcessFailedKind == CoreWebView2ProcessFailedKind.BrowserProcessExited)
            {
                Log("killed", "browser process");
                MessageBox.Show(this, "The browser part of the program has stopped. Please start it again.", Sites.Title, MessageBoxButtons.OK, MessageBoxIcon.Warning);
                Application.Exit();
                return;
            }
            if (e.ProcessFailedKind != CoreWebView2ProcessFailedKind.RenderProcessExited || asking) return;
            Log("killed", Sites.Short(page.CoreWebView2.Source));
            if (state.CountRecent("killed", 60) < 2) { page.CoreWebView2.Reload(); return; }
            asking = true;
            // Not inside the event: a dialog there would block the web view.
            BeginInvoke((Action)AskAfterCrash);
        }

        private void AskAfterCrash()
        {
            DialogResult answer = MessageBox.Show(this, "The chess.com page crashed twice within a minute.\n\nYes: load the home page.\nNo: load it without the hints until the next start.",
                Sites.Title, MessageBoxButtons.YesNo, MessageBoxIcon.Warning);
            asking = false;
            if (answer == DialogResult.No)
            {
                Log("safe-mode", "");
                page.CoreWebView2.RemoveScriptToExecuteOnDocumentCreated(scriptId);
            }
            page.CoreWebView2.Navigate(testUrl ?? Sites.Start);
        }

        // Window

        private void SetFullScreen(bool on)
        {
            if (on == fullScreen) return;
            if (on)
            {
                beforeFullScreen = WindowState;
                RememberBounds();
                fullScreen = true;
                WindowState = FormWindowState.Normal; // a maximized window without a border keeps the taskbar in front
                FormBorderStyle = FormBorderStyle.None;
                Bounds = Screen.FromControl(this).Bounds;
            }
            else
            {
                fullScreen = false;
                FormBorderStyle = FormBorderStyle.Sizable;
                Bounds = state.Bounds;
                WindowState = beforeFullScreen;
            }
        }

        private void RememberBounds()
        {
            if (fullScreen) return;
            state.Maximized = WindowState == FormWindowState.Maximized;
            state.Bounds = WindowState == FormWindowState.Normal ? Bounds : RestoreBounds;
        }

        /// <summary>The client area belongs to the page, which the browser paints in a surface of its own,
        /// and underneath it to the mirror. Erasing the background would wipe the mirror out of the
        /// window's surface between two frames, which a recorder reads as a black flash.</summary>
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WmEraseBackground && mirror != null && mirror.Mirroring)
            {
                m.Result = (IntPtr)1;
                return;
            }
            base.WndProc(ref m);
        }

        protected override void OnPaintBackground(PaintEventArgs e)
        {
            if (mirror != null && mirror.Mirroring) return;
            base.OnPaintBackground(e);
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            mirror.Dispose();
            CloseSurface();
            RememberBounds();
            state.Save();
            KeepDisplayOn(false);
            base.OnFormClosing(e);
        }
    }
}
