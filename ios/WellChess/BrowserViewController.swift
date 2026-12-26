import UIKit
import WebKit

/// chess.com in a WKWebView with the WellChess script injected into an isolated content world.
/// The page's own scripts cannot see the script's globals or its message handler.
final class BrowserViewController: UIViewController, WKScriptMessageHandler, WKNavigationDelegate, WKUIDelegate {
    private static let startURL = URL(string: "https://www.chess.com/")!
    private static let allowedHosts = ["chess.com"]

    private let world = WKContentWorld.world(name: "wellchess")
    private var webView: WKWebView!
    private var engine: EngineHost!
    private var engineLoadedOnce = false

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0.031, green: 0.031, blue: 0.039, alpha: 1)

        guard let webRoot = Bundle.main.url(forResource: "Web", withExtension: nil),
              let scriptURL = Bundle.main.url(forResource: "wellchess", withExtension: "js", subdirectory: "Web"),
              let script = try? String(contentsOf: scriptURL, encoding: .utf8) else {
            showFatal("Web resources missing from the app bundle. Run `npm run build` before building the app.")
            return
        }

        engine = EngineHost(webRoot: webRoot)
        view.addSubview(engine.webView)

        let config = WKWebViewConfiguration()
        config.websiteDataStore = .default()
        config.allowsInlineMediaPlayback = true
        config.applicationNameForUserAgent = "Version/18.0 Mobile/15E148 Safari/604.1"
        config.userContentController.addUserScript(WKUserScript(source: script, injectionTime: .atDocumentEnd,
                                                                forMainFrameOnly: true, in: world))
        config.userContentController.add(WeakScriptMessageHandler(self), contentWorld: world, name: "wcEngine")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = view.backgroundColor
        webView.scrollView.backgroundColor = view.backgroundColor
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        let refresh = UIRefreshControl()
        refresh.tintColor = .white
        refresh.addTarget(self, action: #selector(reloadPage), for: .valueChanged)
        webView.scrollView.refreshControl = refresh

        webView.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            webView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        engine.onLines = { [weak self] lines in self?.deliverToPage(lines) }
        engine.onStatus = { [weak self] kind, detail in
            guard let self else { return }
            if kind == "loaded" {
                // A second load means the engine process restarted: the page must re-run its UCI handshake.
                if self.engineLoadedOnce { self.callPage("if (window.__wellchessEngineReset) window.__wellchessEngineReset()") }
                self.engineLoadedOnce = true
            } else if kind == "error" {
                NSLog("[WellChess] engine error: %@", detail)
            }
        }

        webView.load(URLRequest(url: Self.startURL))
    }

    @objc private func reloadPage() {
        webView.reload()
        webView.scrollView.refreshControl?.endRefreshing()
    }

    // MARK: Bridge

    /// Page script -> engine. Only plain UCI command strings pass.
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "wcEngine", let command = message.body as? String,
              command.count <= 4096, !command.contains("\n"), !command.contains("\r") else { return }
        engine.send(command)
    }

    private func deliverToPage(_ lines: [String]) {
        webView.callAsyncJavaScript("if (window.__wellchessEngineLines) window.__wellchessEngineLines(lines)",
                                    arguments: ["lines": lines], in: nil, in: world, completionHandler: nil)
    }

    private func callPage(_ js: String) {
        webView.callAsyncJavaScript(js, arguments: [:], in: nil, in: world, completionHandler: nil)
    }

    // MARK: Navigation

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        // A full page load replaces the script instance; stop any search the old page started.
        engine.send("stop")
    }

    // async variants: the completion-handler forms carry @Sendable in the iOS 18 SDK and a signature
    // without it may silently fail to match the optional requirement.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if let scheme = url.scheme?.lowercased(), !["https", "http", "about", "blob", "data"].contains(scheme) {
            _ = await UIApplication.shared.open(url)
            return .cancel
        }
        // Top-level links that leave chess.com open in Safari; subframes (ads, sign-in widgets) load in place.
        if navigationAction.targetFrame?.isMainFrame ?? true, navigationAction.navigationType == .linkActivated,
           let host = url.host?.lowercased(), !Self.allowedHosts.contains(where: { host == $0 || host.hasSuffix("." + $0) }) {
            _ = await UIApplication.shared.open(url)
            return .cancel
        }
        return .allow
    }

    /// target=_blank / window.open: load in the same web view.
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration,
                 for navigationAction: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if navigationAction.targetFrame == nil, navigationAction.request.url != nil {
            webView.load(navigationAction.request)
        }
        return nil
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        webView.reload()
    }

    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async {
        await withCheckedContinuation { (done: CheckedContinuation<Void, Never>) in
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume() })
            present(alert, animated: true)
        }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String,
                 initiatedByFrame frame: WKFrameInfo) async -> Bool {
        await withCheckedContinuation { (done: CheckedContinuation<Bool, Never>) in
            let alert = UIAlertController(title: nil, message: message, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: "Отмена", style: .cancel) { _ in done.resume(returning: false) })
            alert.addAction(UIAlertAction(title: "OK", style: .default) { _ in done.resume(returning: true) })
            present(alert, animated: true)
        }
    }

    private func showFatal(_ text: String) {
        let label = UILabel()
        label.text = text
        label.textColor = .white
        label.numberOfLines = 0
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            label.leadingAnchor.constraint(greaterThanOrEqualTo: view.leadingAnchor, constant: 24),
        ])
    }
}
