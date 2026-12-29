import UIKit

/// Keeps the app's own pixels out of screen recordings, screenshots and AirPlay mirroring while they stay
/// on the screen in front of the user.
///
/// A secure text field draws into a layer that iOS leaves out of every capture path. The view that owns
/// that layer takes subviews like any other, and what goes inside inherits the exclusion. UIKit does not
/// publish the view, so a version that no longer exposes it leaves `canvas` nil and the app reports that
/// hiding is unavailable instead of pretending it worked.
///
/// `UIScreen.isCaptured` is the public half: it says whether a recording or a mirrored display is running
/// right now, which is what the panel shows next to the switch.
final class CaptureShield {
    /// Held for as long as the canvas is used: the canvas belongs to this field's view tree.
    private let field = UITextField()

    /// The view iOS keeps out of captures, or nil on a system that does not expose it.
    let canvas: UIView?

    init() {
        field.isSecureTextEntry = true
        field.isUserInteractionEnabled = false
        let found = field.subviews.first { String(describing: type(of: $0)).contains("CanvasView") }
        if let found {
            found.translatesAutoresizingMaskIntoConstraints = false
            found.isUserInteractionEnabled = true
            found.backgroundColor = .clear
            // The field's own text layer: nothing of the field itself should show through.
            for sub in found.subviews { sub.removeFromSuperview() }
        }
        canvas = found
    }

    var isAvailable: Bool { canvas != nil }

    var isCaptured: Bool { UIScreen.main.isCaptured }

    /// Calls `change` whenever a recording or a mirrored display starts or stops.
    func onCaptureChange(_ change: @escaping (Bool) -> Void) -> NSObjectProtocol {
        NotificationCenter.default.addObserver(forName: UIScreen.capturedDidChangeNotification,
                                               object: nil, queue: .main) { [weak self] _ in
            change(self?.isCaptured ?? false)
        }
    }
}
