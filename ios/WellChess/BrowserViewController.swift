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

    /// Hiding the app from recordings: see CaptureShield. The choice is kept across launches, the capture
    /// state is not - it is read from the screen every time the panel asks.
    private static let ghostKey = "wc.ghost"
    private let shield = CaptureShield()
    private var ghost = UserDefaults.standard.bool(forKey: BrowserViewController.ghostKey)
    private var captureObserver: NSObjectProtocol?

    /// Native event log, kept across reloads and launches so a page restart can be explained afterwards.
    private static let logKey = "wc.events"
    private static let logLimit = 40
    private var events: [[String: Any]] = (UserDefaults.standard.array(forKey: BrowserViewController.logKey) as? [[String: Any]]) ?? []

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    private func log(_ kind: String, _ detail: String = "") {
        events.append(["t": Date().timeIntervalSince1970 * 1000, "kind": kind, "detail": String(detail.prefix(200))])
        if events.count > Self.logLimit { events.removeFirst(events.count - Self.logLimit) }
        UserDefaults.standard.set(events, forKey: Self.logKey)
        NSLog("[WellChess] %@ %@", kind, detail)
        pushLog()
    }

    private func pushLog() {
        guard webView != nil else { return }
        let state: [String: Any] = ["adblock": ContentBlocker.isEnabled,
                                    "ghost": ghost && shield.isAvailable,
                                    "ghostAvailable": shield.isAvailable,
                                    "capture": shield.isCaptured]
        webView.callAsyncJavaScript("if (window.__wellchessNativeLog) window.__wellchessNativeLog(events, state)",
                                    arguments: ["events": events, "state": state],
                                    in: nil, in: world, completionHandler: nil)
    }

    private func recentKills(within seconds: Double) -> Int {
        let since = (Date().timeIntervalSince1970 - seconds) * 1000
        return events.filter { ($0["kind"] as? String) == "killed" && (($0["t"] as? Double) ?? 0) >= since }.count
    }

    deinit {
        if let captureObserver { NotificationCenter.default.removeObserver(captureObserver) }
    }

    override func didReceiveMemoryWarning() {
        super.didReceiveMemoryWarning()
        log("memory")
        // Give the memory back to the page: the engine process restarts by itself a few seconds later.
        engine?.suspend(for: 8)
    }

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
        config.userContentController.add(WeakScriptMessageHandler(self), contentWorld: world, name: "wcNative")

        webView = WKWebView(frame: .zero, configuration: config)
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = view.backgroundColor
        webView.scrollView.backgroundColor = view.backgroundColor
        if #available(iOS 16.4, *) { webView.isInspectable = true }
        // No pull-to-refresh: on a board page a downward piece drag near the top could reload the game.
        // The panel has an explicit reload button instead.

        webView.translatesAutoresizingMaskIntoConstraints = false
        installCanvas()
        mountWebView()
        if ghost && !shield.isAvailable {
            ghost = false
            UserDefaults.standard.set(false, forKey: Self.ghostKey)
            log("ghost-failed", "no canvas view")
        }
        captureObserver = shield.onCaptureChange { [weak self] on in
            self?.log("capture", on ? "started" : "stopped")
        }

        engine.onLines = { [weak self] lines in self?.deliverToPage(lines) }
        engine.onStatus = { [weak self] kind, detail in
            guard let self else { return }
            if kind == "loaded" {
                // A second load means the engine process restarted: the page must re-run its UCI handshake.
                if self.engineLoadedOnce { self.callPage("if (window.__wellchessEngineReset) window.__wellchessEngineReset()") }
                self.engineLoadedOnce = true
            } else if kind == "error" {
                self.log("engine-error", detail)
            } else if kind == "restarted" {
                self.log("engine-killed")
            } else if kind == "suspended" {
                self.log("engine-paused")
            } else if kind == "probe" {
                self.log("engine-probe", detail)
            }
        }

        log("launch", Bundle.main.infoDictionary?["CFBundleShortVersionString"] as? String ?? "")
        Task { @MainActor in
            await self.applyContentBlocker(ContentBlocker.isEnabled)
            self.webView.load(URLRequest(url: Self.startURL))
        }
    }

    /// The excluded view fills the same frame the page would have had, so moving the page into it changes
    /// nothing on screen.
    private func installCanvas() {
        guard let canvas = shield.canvas else { return }
        view.addSubview(canvas)
        NSLayoutConstraint.activate([
            canvas.topAnchor.constraint(equalTo: view.safeAreaLayoutGuide.topAnchor),
            canvas.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            canvas.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            canvas.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])
    }

    /// Moves the page between the normal view and the excluded one. WebKit keeps the page, its scroll
    /// position and the running search across the move; only the parent changes.
    private func mountWebView() {
        let parent: UIView = (ghost && shield.canvas != nil) ? shield.canvas! : view
        guard webView.superview !== parent else { return }
        webView.removeFromSuperview()
        parent.addSubview(webView)
        let top = parent === view ? view.safeAreaLayoutGuide.topAnchor : parent.topAnchor
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: top),
            webView.bottomAnchor.constraint(equalTo: parent.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: parent.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: parent.trailingAnchor),
        ])
    }

    private var ruleList: WKContentRuleList?

    private func applyContentBlocker(_ on: Bool) async {
        let controller = webView.configuration.userContentController
        if on {
            if ruleList == nil {
                do { ruleList = try await ContentBlocker.compile() } catch { log("adblock-failed", error.localizedDescription) }
            }
            if let ruleList { controller.remove(ruleList); controller.add(ruleList) }
        } else if let ruleList {
            controller.remove(ruleList)
        }
    }

    // MARK: Bridge

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        switch message.name {
        case "wcEngine":
            // Page script -> engine. Only plain UCI command strings pass.
            guard let command = message.body as? String,
                  command.count <= 4096, !command.contains("\n"), !command.contains("\r") else { return }
            engine.send(command)
        case "wcNative":
            guard let body = message.body as? [String: Any], let cmd = body["cmd"] as? String else { return }
            switch cmd {
            case "reload":
                log("reload", "panel button")
                webView.reload()
            case "board":
                // The edge-swipe back gesture fires when a piece on the a- or h-file is dragged from the screen edge.
                let onBoard = body["on"] as? Bool ?? false
                webView.allowsBackForwardNavigationGestures = !onBoard
                // Keep the screen on while a board is open: thinking over a move involves no touches.
                UIApplication.shared.isIdleTimerDisabled = onBoard
            case "haptic":
                UIImpactFeedbackGenerator(style: .light).impactOccurred()
            case "restartEngine":
                engine.suspend(for: 0.5)
            case "adblock":
                let on = body["on"] as? Bool ?? true
                ContentBlocker.isEnabled = on
                log("adblock", on ? "on" : "off")
                Task { @MainActor in
                    await self.applyContentBlocker(on)
                    self.webView.reload()
                }
            case "ghost":
                let on = (body["on"] as? Bool ?? false) && shield.isAvailable
                ghost = on
                UserDefaults.standard.set(on, forKey: Self.ghostKey)
                mountWebView()
                log("ghost", on ? "on" : "off")
            case "clearLog":
                events.removeAll()
                UserDefaults.standard.removeObject(forKey: Self.logKey)
                pushLog()
            case "hello":
                pushLog()
            case "log":
                // Page-side engine milestones; only known kinds, so the page cannot fill the log with arbitrary text.
                guard let kind = body["kind"] as? String, ["engine-ready", "engine-timeout"].contains(kind) else { return }
                log(kind, body["detail"] as? String ?? "")
            default:
                break
            }
        default:
            break
        }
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
        log("load", webView.url.map { ($0.host ?? "") + $0.path } ?? "")
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        logLoadFailure(error)
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        logLoadFailure(error)
    }

    /// NSURLErrorCancelled (-999) only means one navigation replaced another; it is not a failure.
    private func logLoadFailure(_ error: Error) {
        let ns = error as NSError
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return }
        log("load-failed", ns.localizedDescription)
    }

    // async variants: the completion-handler forms carry @Sendable in the iOS 18 SDK and a signature
    // without it may silently fail to match the optional requirement.
    func webView(_ webView: WKWebView, decidePolicyFor navigationAction: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = navigationAction.request.url else { return .cancel }
        if navigationAction.targetFrame?.isMainFrame ?? false {
            // Tells a reload the site asked for apart from one caused by iOS killing the page.
            if navigationAction.navigationType == .reload { log("site-reload", url.path) }
            else if navigationAction.navigationType == .backForward { log("back-forward", url.path) }
        }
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
        if navigationAction.targetFrame == nil, let url = navigationAction.request.url {
            log("popup", (url.host ?? "") + url.path)
            webView.load(navigationAction.request)
        }
        return nil
    }

    /// iOS killed the page's content process (usually memory pressure). Reload once; if it keeps dying,
    /// stop the loop and let the user choose, including a reload without the WellChess script to tell
    /// whether the script is involved.
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        log("killed", webView.url?.path ?? "")
        if recentKills(within: 60) < 2 {
            webView.reload()
            return
        }
        let alert = UIAlertController(
            title: "Page unloaded again",
            message: "iOS closed the chess.com page twice within a minute, usually because memory ran low. Reload it, or check whether it happens without WellChess.",
            preferredStyle: .alert)
        // Reloading the same heavy page usually dies again; the home page is light and breaks the loop.
        alert.addAction(UIAlertAction(title: "Home page", style: .default) { [weak self] _ in
            self?.log("reload", "home after kill alert")
            self?.webView.load(URLRequest(url: Self.startURL))
        })
        alert.addAction(UIAlertAction(title: "Reload", style: .default) { [weak self] _ in
            self?.log("reload", "after kill alert")
            self?.webView.reload()
        })
        alert.addAction(UIAlertAction(title: "Without WellChess (until restart)", style: .default) { [weak self] _ in
            guard let self else { return }
            self.log("safe-mode")
            self.webView.configuration.userContentController.removeAllUserScripts()
            self.webView.reload()
        })
        present(alert, animated: true)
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
            alert.addAction(UIAlertAction(title: "Cancel", style: .cancel) { _ in done.resume(returning: false) })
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
