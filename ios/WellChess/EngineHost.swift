import UIKit
import WebKit

/// Runs Stockfish (WASM, single-threaded) in a hidden WKWebView loaded from wellchess://app/engine/engine.html.
/// Commands go in through `send(_:)`; engine output comes back in batches through `onLines`.
@MainActor
final class EngineHost: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    let webView: WKWebView
    var onLines: (([String]) -> Void)?
    var onStatus: ((String, String) -> Void)?

    private var loaded = false
    private var pending: [String] = []
    private var suspended = false
    private static let engineURL = URL(string: "\(LocalSchemeHandler.scheme)://app/engine/engine.html")!

    /// Unloads the engine page to free its memory, then loads it again after `seconds`.
    /// Commands sent meanwhile are dropped: the page re-runs its UCI handshake when the engine reports "loaded".
    func suspend(for seconds: Double) {
        guard !suspended else { return }
        suspended = true
        loaded = false
        pending.removeAll()
        webView.load(URLRequest(url: URL(string: "about:blank")!))
        onStatus?("suspended", "")
        Task { @MainActor [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(seconds * 1_000_000_000))
            guard let self else { return }
            self.suspended = false
            self.webView.load(URLRequest(url: Self.engineURL))
        }
    }

    init(webRoot: URL) {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalSchemeHandler(root: webRoot), forURLScheme: LocalSchemeHandler.scheme)
        webView = WKWebView(frame: CGRect(x: 0, y: 0, width: 2, height: 2), configuration: config)
        super.init()
        // The web view copied `config`; register on the live controller.
        webView.configuration.userContentController.add(WeakScriptMessageHandler(self), name: "wcOut")
        webView.navigationDelegate = self
        webView.isUserInteractionEnabled = false
        webView.alpha = 0.01 // kept in the view hierarchy so WebKit does not throttle its timers
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        webView.load(URLRequest(url: Self.engineURL))
    }

    func send(_ command: String) {
        if suspended { return }
        guard loaded else {
            pending.append(command)
            return
        }
        webView.callAsyncJavaScript("WCE.send(cmd)", arguments: ["cmd": command], in: nil, in: .page, completionHandler: nil)
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        if let lines = message.body as? [String] {
            onLines?(lines)
        } else if let status = message.body as? [String: Any], let kind = status["status"] as? String {
            if kind == "loaded" {
                loaded = true
                let queued = pending
                pending.removeAll()
                queued.forEach(send)
            }
            onStatus?(kind, status["detail"] as? String ?? "")
        }
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        onStatus?("error", error.localizedDescription)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        onStatus?("error", error.localizedDescription)
    }

    /// WebKit killed the engine's content process (memory pressure): reload it.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        loaded = false
        onStatus?("restarted", "engine process terminated")
        if !suspended { webView.load(URLRequest(url: Self.engineURL)) }
    }
}

/// WKUserContentController retains its handlers; this breaks the retain cycle.
@MainActor
final class WeakScriptMessageHandler: NSObject, WKScriptMessageHandler {
    private weak var target: WKScriptMessageHandler?

    init(_ target: WKScriptMessageHandler) {
        self.target = target
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        target?.userContentController(userContentController, didReceive: message)
    }
}
