using System;
using System.Collections.Generic;
using System.Drawing;
using System.IO;
using System.Linq;
using System.Web.Script.Serialization;

namespace WellChess
{
    /// <summary>One line of the event log shown under Setup, Diagnostics. Field names are what src/diag.js reads.</summary>
    public sealed class LogEvent
    {
        public double t { get; set; }
        public string kind { get; set; }
        public string detail { get; set; }
    }

    /// <summary>What the program keeps between launches. The hint settings and the games live in the page's own storage.</summary>
    public sealed class AppState
    {
        private const int LogLimit = 40;
        private const int DetailLimit = 200;

        public bool AdBlock { get; set; }
        public bool Ghost { get; set; }
        public bool Maximized { get; set; }
        public int X { get; set; }
        public int Y { get; set; }
        public int Width { get; set; }
        public int Height { get; set; }
        public List<LogEvent> Events { get; set; }

        private string path;

        public AppState() { AdBlock = true; Events = new List<LogEvent>(); }

        public static double Now { get { return (DateTime.UtcNow - new DateTime(1970, 1, 1, 0, 0, 0, DateTimeKind.Utc)).TotalMilliseconds; } }

        [ScriptIgnore] public Rectangle Bounds
        {
            get { return new Rectangle(X, Y, Width, Height); }
            set { X = value.X; Y = value.Y; Width = value.Width; Height = value.Height; }
        }

        public static AppState Load(string folder)
        {
            string file = Path.Combine(folder, "state.json");
            AppState state = null;
            try { if (File.Exists(file)) state = Json.Serializer.Deserialize<AppState>(File.ReadAllText(file)); }
            catch (Exception e) { if (!(e is IOException || e is UnauthorizedAccessException || e is ArgumentException || e is InvalidOperationException)) throw; }
            state = state ?? new AppState();
            state.Events = (state.Events ?? new List<LogEvent>()).Where(e => e != null && e.kind != null).ToList();
            state.path = file;
            return state;
        }

        /// <summary>Written to a second file first, so a crash cannot leave half a file.</summary>
        public void Save()
        {
            string next = path + ".new";
            try
            {
                File.WriteAllText(next, Json.Serializer.Serialize(this));
                if (File.Exists(path)) File.Replace(next, path, null); else File.Move(next, path);
            }
            catch (IOException) { }
            catch (UnauthorizedAccessException) { }
        }

        public void Log(string kind, string detail)
        {
            detail = detail ?? "";
            Events.Add(new LogEvent { t = Now, kind = kind, detail = detail.Length > DetailLimit ? detail.Substring(0, DetailLimit) : detail });
            if (Events.Count > LogLimit) Events.RemoveRange(0, Events.Count - LogLimit);
        }

        public int CountRecent(string kind, double seconds)
        {
            double since = Now - seconds * 1000;
            return Events.Count(e => e.kind == kind && e.t >= since);
        }
    }

    internal static class Json
    {
        public static readonly JavaScriptSerializer Serializer = new JavaScriptSerializer { MaxJsonLength = 16 * 1024 * 1024 };
    }
}
