import UIKit
import WebKit

/// Passes a touch on to whatever is behind it unless the touch lands on one of `holes` - the shapes the
/// surface says belong to WellChess, its button and its panel. Everything else on the board stays the
/// page's: a piece under an arrow is dragged as if nothing were drawn over it.
final class PassthroughView: UIView {
    var holes: [CGRect] = []

    override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? {
        guard holes.contains(where: { $0.contains(point) }) else { return nil }
        return super.hitTest(point, with: event)
    }
}

/// The second web view: the panel, the floating button, the arrows and the evaluation bar, drawn over
/// the page and inside the capture shield, so a screen recording holds chess.com without them.
///
/// It loads surface.html from the app bundle, never the site, and talks only to the app.
@MainActor
final class SurfaceHost: NSObject, WKScriptMessageHandler, WKNavigationDelegate {
    static let url = URL(string: "\(LocalSchemeHandler.scheme)://app/surface.html")!

    /// The view to put into the shield; the web view fills it.
    let container = PassthroughView()
    let webView: WKWebView

    /// A message the surface sent: ("wcPage", body) for the page, ("wcNative", body) for the app.
    var onMessage: ((String, Any) -> Void)?

    private var loaded = false
    private var pending: [Any] = []

    /// canvas: the view the capture shield keeps out of recordings, or nil when this iOS version has
    /// none. It sits between the passthrough container and the web view, so touches are decided before
    /// the shield sees them and the pixels are still excluded.
    init(webRoot: URL, canvas: UIView?) {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(LocalSchemeHandler(root: webRoot), forURLScheme: LocalSchemeHandler.scheme)
        webView = WKWebView(frame: .zero, configuration: config)
        super.init()
        webView.configuration.userContentController.add(WeakScriptMessageHandler(self), name: "wcPage")
        webView.configuration.userContentController.add(WeakScriptMessageHandler(self), name: "wcNative")
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = .clear
        webView.scrollView.backgroundColor = .clear
        webView.scrollView.isScrollEnabled = false
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) { webView.isInspectable = true }

        container.backgroundColor = .clear
        container.translatesAutoresizingMaskIntoConstraints = false
        webView.translatesAutoresizingMaskIntoConstraints = false
        let middle: UIView
        if let canvas {
            canvas.translatesAutoresizingMaskIntoConstraints = false
            canvas.backgroundColor = .clear
            container.addSubview(canvas)
            NSLayoutConstraint.activate([
                canvas.topAnchor.constraint(equalTo: container.topAnchor),
                canvas.bottomAnchor.constraint(equalTo: container.bottomAnchor),
                canvas.leadingAnchor.constraint(equalTo: container.leadingAnchor),
                canvas.trailingAnchor.constraint(equalTo: container.trailingAnchor),
            ])
            middle = canvas
        } else {
            middle = container
        }
        middle.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.topAnchor.constraint(equalTo: middle.topAnchor),
            webView.bottomAnchor.constraint(equalTo: middle.bottomAnchor),
            webView.leadingAnchor.constraint(equalTo: middle.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: middle.trailingAnchor),
        ])
        webView.load(URLRequest(url: Self.url))
    }

    /// Hands the surface a message from the page. Messages that arrive before it has loaded wait.
    func deliver(_ body: Any) {
        guard loaded else {
            pending.append(body)
            if pending.count > 40 { pending.removeFirst(pending.count - 40) }
            return
        }
        webView.callAsyncJavaScript("if (window.__wellchessSurface) window.__wellchessSurface(m)",
                                    arguments: ["m": body], in: nil, in: .page, completionHandler: nil)
    }

    /// The native event log, the same one the page gets.
    func pushLog(events: [[String: Any]], state: [String: Any]) {
        guard loaded else { return }
        webView.callAsyncJavaScript("if (window.__wellchessNativeLog) window.__wellchessNativeLog(events, state)",
                                    arguments: ["events": events, "state": state], in: nil, in: .page, completionHandler: nil)
    }

    /// Rectangles the surface wants touches for, in the container's own coordinates.
    func setHoles(_ list: [[String: Any]]) {
        container.holes = list.compactMap { r in
            guard let x = r["x"] as? Double, let y = r["y"] as? Double,
                  let w = r["w"] as? Double, let h = r["h"] as? Double, w > 0, h > 0 else { return nil }
            return CGRect(x: x, y: y, width: w, height: h)
        }
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == "wcPage" || message.name == "wcNative" else { return }
        onMessage?(message.name, message.body)
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        loaded = true
        let queued = pending
        pending.removeAll()
        for body in queued { deliver(body) }
    }
}
