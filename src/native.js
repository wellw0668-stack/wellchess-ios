// The app around the page: the iOS app (WKWebView message handlers), the Windows program (WebView2) or none, a plain browser.

const webkit = (name) => (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers[name]) || null;
const webview = () => (window.chrome && window.chrome.webview) || null;

/** 'ios' | 'windows' | 'web' */
export const platform = () => (webkit('wcNative') ? 'ios' : webview() ? 'windows' : 'web');

/** Channel to the app: {postMessage(body)} or null. name: 'wcEngine' (UCI commands) or 'wcNative' ({cmd, ...}). */
export function nativeHandler(name) {
  const w = webview();
  return webkit(name) || (w ? { postMessage: (body) => w.postMessage({ to: name, body }) } : null);
}
