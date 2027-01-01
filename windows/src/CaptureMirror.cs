using System;
using System.Runtime.InteropServices;
using System.Windows.Forms;

namespace WellChess
{
    /// <summary>
    /// Keeps a copy of the window, as the desktop compositor draws it, inside the window's own drawing
    /// surface, so that a recorder which captures one window finds the page there.
    ///
    /// The page is painted by the browser on the graphics card and reaches the screen through a surface of
    /// its own that lies over this window. A recording of the whole screen shows it, and so does a window
    /// capture that asks the compositor for the window. A recorder that instead copies the window's own
    /// drawing surface - the older BitBlt way, which OBS still offers as a capture method and other
    /// recorders use by default - finds nothing there but the background colour, and the recording comes
    /// out black. Every program built on this browser behaves the same way.
    ///
    /// So the window is asked, a few times a second, to render itself in full. The compositor answers with
    /// the picture a screen recording would get, and that picture is written into the window's own surface,
    /// underneath the browser's. Nobody sees it, because the browser's surface covers it, and a recorder
    /// that copies the surface now finds the page in it.
    ///
    /// The panel, the button and the arrows are drawn in windows of their own that are left out of every
    /// capture, so they are not in the picture the compositor returns, and not in the mirror either.
    /// </summary>
    internal sealed class CaptureMirror : IDisposable
    {
        /// <summary>About thirty a second: enough for a recording, and the compositor already holds the
        /// picture, so each one costs a render and a copy rather than a new page.</summary>
        private const int IntervalMs = 33;
        private const uint RenderFullContent = 0x00000002; // PW_RENDERFULLCONTENT
        private const int DcxCache = 0x00000002;           // a device context that does not leave out the child window
        private const int SrcCopy = 0x00CC0020;

        [DllImport("user32.dll")] private static extern bool PrintWindow(IntPtr window, IntPtr dc, uint flags);
        [DllImport("user32.dll")] private static extern IntPtr GetDCEx(IntPtr window, IntPtr region, int flags);
        [DllImport("user32.dll")] private static extern IntPtr GetDC(IntPtr window);
        [DllImport("user32.dll")] private static extern int ReleaseDC(IntPtr window, IntPtr dc);
        [DllImport("user32.dll")] private static extern bool GetWindowRect(IntPtr window, out Rect r);
        [DllImport("user32.dll")] private static extern bool GetClientRect(IntPtr window, out Rect r);
        [DllImport("user32.dll")] private static extern bool ClientToScreen(IntPtr window, ref Point p);
        [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleDC(IntPtr dc);
        [DllImport("gdi32.dll")] private static extern IntPtr CreateCompatibleBitmap(IntPtr dc, int width, int height);
        [DllImport("gdi32.dll")] private static extern IntPtr SelectObject(IntPtr dc, IntPtr o);
        [DllImport("gdi32.dll")] private static extern bool DeleteObject(IntPtr o);
        [DllImport("gdi32.dll")] private static extern bool DeleteDC(IntPtr dc);
        [DllImport("gdi32.dll")] private static extern bool BitBlt(IntPtr dst, int x, int y, int w, int h, IntPtr src, int sx, int sy, int rop);

        [StructLayout(LayoutKind.Sequential)]
        private struct Rect { public int Left, Top, Right, Bottom; }

        [StructLayout(LayoutKind.Sequential)]
        private struct Point { public int X, Y; }

        private readonly Form window;
        private readonly Timer timer = new Timer();
        private IntPtr memoryDc, bitmap, replaced;
        private int width, height;
        private int clientWidth, clientHeight, clientX, clientY;
        private bool busy, disposed;

        public CaptureMirror(Form window)
        {
            this.window = window;
            timer.Interval = IntervalMs;
            timer.Tick += OnTick;
        }

        /// <summary>True once a frame has been written into the window's surface.</summary>
        public bool Mirroring { get; private set; }

        public void Start()
        {
            if (disposed) return;
            timer.Start();
        }

        public void Stop()
        {
            timer.Stop();
            Mirroring = false;
        }

        private void OnTick(object sender, EventArgs e)
        {
            if (busy) return; // a render that outlasts the interval must not start a second one
            busy = true;
            try { Draw(); }
            finally { busy = false; }
        }

        private void Draw()
        {
            if (disposed || window.IsDisposed || !window.IsHandleCreated) return;
            if (!window.Visible || window.WindowState == FormWindowState.Minimized) return;

            IntPtr handle = window.Handle;
            Rect outer, client;
            if (!GetWindowRect(handle, out outer) || !GetClientRect(handle, out client)) return;
            int outerWidth = outer.Right - outer.Left, outerHeight = outer.Bottom - outer.Top;
            int clientWidth = client.Right - client.Left, clientHeight = client.Bottom - client.Top;
            if (outerWidth <= 0 || outerHeight <= 0 || clientWidth <= 0 || clientHeight <= 0) return;

            Point origin = new Point();
            if (!ClientToScreen(handle, ref origin)) return;
            int offsetX = origin.X - outer.Left, offsetY = origin.Y - outer.Top;
            if (offsetX < 0 || offsetY < 0) return;
            if (offsetX + clientWidth > outerWidth || offsetY + clientHeight > outerHeight) return;

            if (!Fit(outerWidth, outerHeight)) return;
            // The whole window is rendered, borders included, and only the client area is copied back:
            // the frame and the title bar are the system's to draw and are already in the capture.
            if (!PrintWindow(handle, memoryDc, RenderFullContent)) return;

            IntPtr surface = GetDCEx(handle, IntPtr.Zero, DcxCache);
            if (surface == IntPtr.Zero) return;
            try
            {
                Mirroring = BitBlt(surface, 0, 0, clientWidth, clientHeight, memoryDc, offsetX, offsetY, SrcCopy);
            }
            finally { ReleaseDC(handle, surface); }
            if (!Mirroring) return;
            this.clientWidth = clientWidth;
            this.clientHeight = clientHeight;
            clientX = offsetX;
            clientY = offsetY;
        }

        /// <summary>Keeps one bitmap the size of the window; a resize throws the old one away.</summary>
        private bool Fit(int w, int h)
        {
            if (memoryDc != IntPtr.Zero && w == width && h == height) return true;
            Release();
            IntPtr screen = GetDC(IntPtr.Zero);
            if (screen == IntPtr.Zero) return false;
            try
            {
                memoryDc = CreateCompatibleDC(screen);
                if (memoryDc == IntPtr.Zero) return false;
                bitmap = CreateCompatibleBitmap(screen, w, h);
                if (bitmap == IntPtr.Zero) { DeleteDC(memoryDc); memoryDc = IntPtr.Zero; return false; }
            }
            finally { ReleaseDC(IntPtr.Zero, screen); }
            replaced = SelectObject(memoryDc, bitmap);
            width = w;
            height = h;
            return true;
        }

        private void Release()
        {
            if (memoryDc != IntPtr.Zero)
            {
                if (replaced != IntPtr.Zero) SelectObject(memoryDc, replaced);
                DeleteDC(memoryDc);
            }
            if (bitmap != IntPtr.Zero) DeleteObject(bitmap);
            memoryDc = IntPtr.Zero;
            bitmap = IntPtr.Zero;
            replaced = IntPtr.Zero;
            width = 0;
            height = 0;
        }

        public void Dispose()
        {
            if (disposed) return;
            disposed = true;
            timer.Stop();
            timer.Tick -= OnTick;
            timer.Dispose();
            Release();
            Mirroring = false;
        }
    }
}
