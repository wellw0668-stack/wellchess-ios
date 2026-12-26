// Engine host page, loaded by the app as wellchess://app/engine/engine.html in a hidden WKWebView.
// Native -> engine:  WCE.send(cmd)
// Engine -> native:  webkit.messageHandlers.wcOut.postMessage([lines])   (batched per animation frame)
// Status  -> native:  webkit.messageHandlers.wcOut.postMessage({status, detail})
(function () {
  var out = window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.wcOut;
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

  try {
    worker = new Worker('stockfish-19-lite-single.js');
    worker.onmessage = function (e) { onLine(e.data); };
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
