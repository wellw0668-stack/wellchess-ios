import Foundation
import WebKit

/// Blocks third-party ad and header-bidding hosts to cut the page's memory use.
/// Hosts measured on www.chess.com/play/computer (desktop guest, 2026-12-26): 18 iframes, almost all of them ads.
/// The page itself, chess.com's own engine (explanation-engine.wasm, ~21.9 MB) and the sign-in hosts are not touched.
enum ContentBlocker {
    static let identifier = "wellchess-ads-v1"
    static let enabledKey = "wc.adblock"

    static let hosts = [
        "doubleclick.net", "googlesyndication.com", "googletagservices.com", "googleadservices.com",
        "amazon-adsystem.com", "aditude.io", "ad-delivery.net", "vidazoo.com", "quantserve.com",
        "confiant-integrations.net", "btloader.com", "criteo.com", "criteo.net", "pubmatic.com", "media.net",
        "cootlogix.com", "rubiconproject.com", "smartadserver.com", "openx.net", "indexww.com", "3lift.com",
        "33across.com", "rlcdn.com", "dns-finder.com", "adnxs.com", "adsrvr.org", "casalemedia.com",
        "sharethrough.com", "taboola.com", "outbrain.com", "teads.tv", "yieldmo.com", "sonobi.com",
    ]

    static var isEnabled: Bool {
        get { UserDefaults.standard.object(forKey: enabledKey) as? Bool ?? true }
        set { UserDefaults.standard.set(newValue, forKey: enabledKey) }
    }

    static func ruleListJSON() -> String {
        let rules = hosts.map { host -> String in
            let escaped = host.replacingOccurrences(of: ".", with: "\\\\.")
            return #"{"trigger":{"url-filter":"^[^:]+://+([^:/]+\\.)?"# + escaped + #"[:/]","load-type":["third-party"]},"action":{"type":"block"}}"#
        }
        return "[" + rules.joined(separator: ",") + "]"
    }

    static func compile() async throws -> WKContentRuleList {
        guard let store = await WKContentRuleListStore.default() else {
            throw NSError(domain: "WellChess", code: 1, userInfo: [NSLocalizedDescriptionKey: "no rule list store"])
        }
        let list = try await store.compileContentRuleList(forIdentifier: identifier, encodedContentRuleList: ruleListJSON())
        guard let list else {
            throw NSError(domain: "WellChess", code: 2, userInfo: [NSLocalizedDescriptionKey: "empty rule list"])
        }
        return list
    }
}
