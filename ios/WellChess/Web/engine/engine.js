// Engine host page, loaded by the app as wellchess://app/engine/engine.html in a hidden WKWebView
// and by the Windows program in a WebView2 of its own.
// Native -> engine:  WCE.send(cmd)
// Engine -> native:  webkit.messageHandlers.wcOut.postMessage([lines])   (batched per animation frame)
// Status  -> native:  webkit.messageHandlers.wcOut.postMessage({status, detail})
(function () {
  var out = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.wcOut;
  var view = !out && window.chrome && window.chrome.webview;
  if (view) out = { postMessage: function (m) { view.postMessage(m); } }; // Windows program: windows/src/EngineHost.cs
  var post = function (m) { if (out) out.postMessage(m); };
  // Desktop dev harness only (tools/dev-inject.js): the page embeds this file in an iframe.
  if (!out && window.parent !== window) {
    post = function (m) { window.parent.postMessage({ wce: m }, '*'); };
    window.addEventListener('message', function (e) { if (e.data && typeof e.data.wceSend === 'string') window.WCE.send(e.data.wceSend); });
  }
  var queue = [];
  var flushScheduled = false;
  var pending = [];
  var worker = null;

  function flush() {
    flushScheduled = false;
    if (!queue.length) return;
    var batch = queue;
    queue = [];
    post(batch);
  }

  function onLine(line) {
    if (typeof line !== 'string') return;
    queue.push(line);
    // bestmove / readyok / uciok must not wait behind a frame: flush immediately.
    if (/^(bestmove|readyok|uciok)/.test(line)) { flush(); return; }
    if (!flushScheduled) { flushScheduled = true; setTimeout(flush, 40); }
  }

  // Self-test for the diagnostics log: can this page fetch the wasm through the app's URL scheme,
  // and how long until the worker prints its first line.
  var started = Date.now();
  var firstLine = false;
  try {
    fetch('stockfish-19-lite-single.wasm').then(function (r) {
      return r.arrayBuffer().then(function (b) {
        post({ status: 'probe', detail: 'wasm HTTP ' + r.status + ', ' + b.byteLength + ' B, ' + (r.headers.get('content-type') || '?') });
      });
    }).catch(function (e) { post({ status: 'probe', detail: 'wasm fetch failed: ' + e }); });
  } catch (e) { post({ status: 'probe', detail: 'fetch unavailable: ' + e }); }

  try {
    worker = new Worker('stockfish-19-lite-single.js');
    worker.onmessage = function (e) {
      if (!firstLine) { firstLine = true; post({ status: 'probe', detail: 'first engine line after ' + (Date.now() - started) + ' ms: ' + String(e.data).slice(0, 80) }); }
      onLine(e.data);
    };
    worker.onmessageerror = function () { post({ status: 'error', detail: 'worker message error' }); };
    worker.onerror = function (e) { post({ status: 'error', detail: String(e.message || e) }); };
    for (var i = 0; i < pending.length; i++) worker.postMessage(pending[i]);
    pending = [];
    post({ status: 'loaded' });
  } catch (err) {
    post({ status: 'error', detail: String(err) });
  }

  window.WCE = {
    send: function (cmd) {
      if (typeof cmd !== 'string' || cmd.length > 4096 || /[\r\n]/.test(cmd)) return;
      if (worker) worker.postMessage(cmd); else pending.push(cmd);
    },
  };
})();
