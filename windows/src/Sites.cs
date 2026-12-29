using System;
using System.Linq;

namespace WellChess
{
    /// <summary>Which hosts the window opens itself, which get blocked and which go to the default browser.</summary>
    internal static class Sites
    {
        public const string Start = "https://www.chess.com/";

        /// <summary>What the window is called before a page has a title of its own.</summary>
        public const string Title = "Chess.com";

        // Sign-in windows of the providers: they answer the page that opened them, so they must stay in the program.
        private static readonly string[] SignIn = { "accounts.google.com", "appleid.apple.com", "facebook.com" };

        // The list of ios/WellChess/ContentBlocker.swift (hosts measured on www.chess.com/play/computer, 2026-12-26).
        public static readonly string[] Ads =
        {
            "doubleclick.net", "googlesyndication.com", "googletagservices.com", "googleadservices.com",
            "amazon-adsystem.com", "aditude.io", "ad-delivery.net", "vidazoo.com", "quantserve.com",
            "confiant-integrations.net", "btloader.com", "criteo.com", "criteo.net", "pubmatic.com", "media.net",
            "cootlogix.com", "rubiconproject.com", "smartadserver.com", "openx.net", "indexww.com", "3lift.com",
            "33across.com", "rlcdn.com", "dns-finder.com", "adnxs.com", "adsrvr.org", "casalemedia.com",
            "sharethrough.com", "taboola.com", "outbrain.com", "teads.tv", "yieldmo.com", "sonobi.com",
        };

        private static bool Within(string host, string domain)
        {
            return host.Equals(domain, StringComparison.OrdinalIgnoreCase) || host.EndsWith("." + domain, StringComparison.OrdinalIgnoreCase);
        }

        private static string HostOf(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri) ? uri.Host : "";
        }

        public static bool IsChess(string url) { return Within(HostOf(url), "chess.com"); }
        public static bool IsSignIn(string url) { string host = HostOf(url); return SignIn.Any(d => Within(host, d)); }
        public static bool IsWeb(string url) { return url.StartsWith("https://", StringComparison.OrdinalIgnoreCase) || url.StartsWith("http://", StringComparison.OrdinalIgnoreCase); }

        /// <summary>Host and path without the query, for the log.</summary>
        public static string Short(string url)
        {
            Uri uri;
            return Uri.TryCreate(url, UriKind.Absolute, out uri) ? uri.Host + uri.AbsolutePath : "";
        }
    }
}
