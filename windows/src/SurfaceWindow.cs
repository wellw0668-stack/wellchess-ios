using System;
using System.Drawing;
using System.Runtime.InteropServices;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace WellChess
{
    /// <summary>
    /// The window WellChess draws in when the program must stay out of screen recordings: the panel, the
    /// floating button, the arrows and the evaluation bar, over a web view of their own. It is a separate
    /// top-level window because WDA_EXCLUDEFROMCAPTURE works on top-level windows only - a child of the
    /// main window could not be left out of the capture while the page in the same window is recorded.
    ///
    /// It sits exactly over the client area of the main window and follows it. Everything the surface does
    /// not paint is the key colour, which makes it both invisible and click-through, so chess.com below
    /// receives the clicks that do not belong to WellChess.
    /// </summary>
    internal sealed class SurfaceWindow : Form
    {
        private const string Host = "surface.wellchess.example"; // .example never resolves; the web folder is mapped to it
        /// <summary>Near-black, close to the theme, so the edges of an arrow blend into their own dark rim.</summary>
        private static readonly Color Key = Color.FromArgb(6, 7, 9);
        /// <summary>Behind the panel, where the window is opaque: the panel's own background.</summary>
        private static readonly Color PanelBack = Color.FromArgb(11, 13, 17);

        [DllImport("user32.dll", SetLastError = true)] private static extern bool SetWindowDisplayAffinity(IntPtr window, uint affinity);
        [DllImport("gdi32.dll")] private static extern IntPtr CreateRectRgn(int left, int top, int right, int bottom);
        [DllImport("gdi32.dll")] private static extern IntPtr CreateRoundRectRgn(int left, int top, int right, int bottom, int w, int h);
        [DllImport("gdi32.dll")] private static extern int CombineRgn(IntPtr dest, IntPtr a, IntPtr b, int mode);
        [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr o);
        [DllImport("user32.dll")] private static extern int SetWindowRgn(IntPtr window, IntPtr region, bool redraw);
        private const uint AffinityNone = 0x00000000;
        private const uint AffinityExclude = 0x00000011; // WDA_EXCLUDEFROMCAPTURE
        private const int RgnOr = 2;
        private const int ToolWindow = 0x00000080; // WS_EX_TOOLWINDOW

        private readonly WebView2 view = new WebView2();
        private readonly Form owner;
        private readonly string part;
        private string shapeKey = "";
        private bool ready;
        private bool loaded;
        private readonly System.Collections.Generic.List<string> pending = new System.Collections.Generic.List<string>();

        /// <summary>A message for the page: {to: 'wcPage' | 'wcNative', body}.</summary>
        public event Action<string, string> Message; // (to, body as JSON)

        /// <summary>False when the system refused to keep this window out of captures.</summary>
        public bool Excluded { get; private set; }

        /// <summary>
        /// part "arrows": the whole client area, see-through and click-through, for the arrows, the marks
        /// and the evaluation bar. The colour key makes it invisible where nothing is drawn, and a layered
        /// window hands every click to the page below - which is what the board needs.
        /// part "panel": no colour key, so clicks land here, and a window region cut to the shapes the
        /// panel reports, so only the panel and its button exist as far as the mouse is concerned.
        /// </summary>
        public SurfaceWindow(Form owner, string part)
        {
            this.owner = owner;
            this.part = part;
            FormBorderStyle = FormBorderStyle.None;
            ShowInTaskbar = false;
            StartPosition = FormStartPosition.Manual;
            Text = Sites.Title; // the same name as the main window: nothing in the window list says what this is
            KeyPreview = false;
            view.Dock = DockStyle.Fill;
            if (part == "arrows")
            {
                BackColor = Key;
                TransparencyKey = Key;
                view.DefaultBackgroundColor = Color.Transparent;
            }
            else
            {
                BackColor = PanelBack;
                view.DefaultBackgroundColor = PanelBack;
            }
            Controls.Add(view);
            Follow();
        }

        /// <summary>The shapes the panel occupies, in CSS pixels of the surface document. Everything else
        /// stops being part of the window, so the page keeps those clicks.</summary>
        public void SetShapes(object[] shapes)
        {
            if (part == "arrows" || !IsHandleCreated) return;
            double scale = DeviceDpi / 96.0;
            var key = new System.Text.StringBuilder();
            IntPtr region = CreateRectRgn(0, 0, 0, 0);
            foreach (object item in shapes ?? new object[0])
            {
                var r = item as System.Collections.Generic.IDictionary<string, object>;
                if (r == null) continue;
                int x = Scaled(r, "x", scale), y = Scaled(r, "y", scale);
                int w = Scaled(r, "w", scale), h = Scaled(r, "h", scale), radius = Scaled(r, "r", scale);
                if (w <= 0 || h <= 0) continue;
                radius = Math.Max(0, Math.Min(radius, Math.Min(w, h) / 2));
                key.Append(x).Append(',').Append(y).Append(',').Append(w).Append(',').Append(h).Append(',').Append(radius).Append(';');
                IntPtr shape = radius > 0
                    ? CreateRoundRectRgn(x, y, x + w, y + h, radius * 2, radius * 2)
                    : CreateRectRgn(x, y, x + w, y + h);
                CombineRgn(region, region, shape, RgnOr);
                DeleteObject(shape);
            }
            if (key.ToString() == shapeKey) { DeleteObject(region); return; }
            shapeKey = key.ToString();
            SetWindowRgn(Handle, region, true); // the window owns the region now; it must not be deleted here
        }

        private static int Scaled(System.Collections.Generic.IDictionary<string, object> r, string name, double scale)
        {
            object value;
            if (!r.TryGetValue(name, out value) || value == null) return 0;
            double d;
            if (!double.TryParse(Convert.ToString(value, System.Globalization.CultureInfo.InvariantCulture),
                                 System.Globalization.NumberStyles.Any, System.Globalization.CultureInfo.InvariantCulture, out d)) return 0;
            return (int)Math.Round(d * scale);
        }

        /// <summary>A tool window, so the pickers that recorders and call apps build leave it out: OBS,
        /// Game Bar, Teams, Discord and the Snipping Tool all drop WS_EX_TOOLWINDOW when they list the
        /// windows a person can record. Without it these windows carry the same name, class and program as
        /// the main window, and a recorder set to one window can land on this one - which is left out of
        /// every capture, so the recording is black. ShowInTaskbar alone does not set the style on a window
        /// that has an owner, so it is set here.</summary>
        protected override CreateParams CreateParams
        {
            get
            {
                CreateParams p = base.CreateParams;
                p.ExStyle |= ToolWindow;
                return p;
            }
        }

        protected override bool ShowWithoutActivation { get { return true; } }

        protected override void OnHandleCreated(EventArgs e)
        {
            base.OnHandleCreated(e);
            Excluded = SetWindowDisplayAffinity(Handle, AffinityExclude);
            if (part != "arrows") SetWindowRgn(Handle, CreateRectRgn(0, 0, 0, 0), false);
        }

        public async Task Start(CoreWebView2Environment environment)
        {
            await view.EnsureCoreWebView2Async(environment);
            CoreWebView2 core = view.CoreWebView2;
            core.Settings.AreDevToolsEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.SetVirtualHostNameToFolderMapping(Host, Folder, CoreWebView2HostResourceAccessKind.DenyCors);
            core.WebMessageReceived += OnWebMessage;
            core.NewWindowRequested += (s, e) => { e.Handled = true; };
            core.NavigationCompleted += (s, e) => { loaded = true; Flush(); };
            core.Navigate("https://" + Host + "/surface.html?part=" + part);
            ready = true;
        }

        public string Folder { get; set; }

        /// <summary>Hands the surface a message the page sent it.</summary>
        /// <summary>A message for the surface. The page is usually there first, so anything that arrives
        /// before the surface document has loaded waits here instead of being lost.</summary>
        public void Deliver(string json)
        {
            if (!ready || IsDisposed || view.CoreWebView2 == null) return;
            if (!loaded) { pending.Add(json); return; }
            Send(json);
        }

        private void Flush()
        {
            if (pending.Count == 0) return;
            string[] waiting = pending.ToArray();
            pending.Clear();
            foreach (string json in waiting) Send(json);
        }

        private async void Send(string json)
        {
            try { await view.CoreWebView2.ExecuteScriptAsync("if (window.__wellchessSurface) window.__wellchessSurface(" + json + ")"); }
            catch (InvalidOperationException) { /* the view is closing or its process has just ended */ }
        }

        /// <summary>Runs a line of JavaScript in the surface document.</summary>
        public Task Run(string script)
        {
            if (!ready || !loaded || IsDisposed || view.CoreWebView2 == null) return Task.FromResult<string>(null);
            return view.CoreWebView2.ExecuteScriptAsync(script);
        }

        /// <summary>Over the client area of the main window, in screen coordinates.</summary>
        public void Follow()
        {
            if (owner == null || owner.IsDisposed || IsDisposed) return;
            Rectangle client = owner.RectangleToScreen(owner.ClientRectangle);
            if (Bounds != client) Bounds = client;
        }

        private void OnWebMessage(object sender, CoreWebView2WebMessageReceivedEventArgs e)
        {
            if (!e.Source.StartsWith("https://" + Host + "/", StringComparison.OrdinalIgnoreCase)) return;
            var message = Json.Serializer.DeserializeObject(e.WebMessageAsJson) as System.Collections.Generic.IDictionary<string, object>;
            object to, body;
            if (message == null || !message.TryGetValue("to", out to) || !message.TryGetValue("body", out body)) return;
            if (Message != null) Message(to as string ?? "", Json.Serializer.Serialize(body));
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing && IsHandleCreated) SetWindowDisplayAffinity(Handle, AffinityNone);
            base.Dispose(disposing);
        }
    }
}
