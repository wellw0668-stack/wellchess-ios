import { nativeHandler, platform } from '../native.js';

/**
 * Line transport to the engine.
 * iOS app: this script runs in the WKContentWorld "wellchess"; the native side owns a hidden engine
 * WebView and relays: postMessage(cmd) -> engine, engine output -> window.__wellchessEngineLines(lines).
 * Windows program: the same through WebView2 (src/native.js, windows/src/EngineHost.cs).
 * Dev (desktop browser): window.__wellchessDevEngine (see tools/dev-inject.js) provides the same shape.
 */
export function createTransport() {
  const t = { onLine: null, send: null, kind: null };
  const deliver = (lines) => { for (const l of lines) if (t.onLine && typeof l === 'string') t.onLine(l); };
  const handler = nativeHandler('wcEngine');
  if (handler) {
    window.__wellchessEngineLines = deliver;
    t.send = (cmd) => handler.postMessage(cmd);
    t.kind = platform();
  } else if (window.__wellchessDevEngine) {
    window.__wellchessDevEngine.onLines = deliver;
    t.send = (cmd) => window.__wellchessDevEngine.send(cmd);
    t.kind = 'dev';
  } else {
    return null;
  }
  return t;
}
