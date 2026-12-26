// Desktop dev harness: run WellChess on chess.com in a normal browser.
// Serve the project folder on http://127.0.0.1:8765 (python -m http.server 8765 --bind 127.0.0.1),
// then in the chess.com tab:  document.head.appendChild(Object.assign(document.createElement('script'), {src: 'http://127.0.0.1:8765/tools/dev-inject.js'}))
(function () {
  if (window.__wellchessDevEngine) return;
  var base = 'http://127.0.0.1:8765/';
  var frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;width:1px;height:1px;left:-10px;top:-10px;border:0;opacity:0';
  frame.src = base + 'ios/WellChess/Web/engine/engine.html';
  var queue = [];
  var loaded = false;
  var dev = {
    onLines: null,
    send: function (cmd) { if (loaded) frame.contentWindow.postMessage({ wceSend: cmd }, '*'); else queue.push(cmd); },
  };
  window.addEventListener('message', function (e) {
    if (e.source !== frame.contentWindow || !e.data || e.data.wce == null) return;
    var m = e.data.wce;
    if (Array.isArray(m)) { if (dev.onLines) dev.onLines(m); }
    else if (m.status === 'loaded') { loaded = true; queue.forEach(function (c) { frame.contentWindow.postMessage({ wceSend: c }, '*'); }); queue = []; }
    else console.warn('[wellchess engine]', m);
  });
  window.__wellchessDevEngine = dev;
  document.documentElement.appendChild(frame);
  var s = document.createElement('script');
  s.src = base + 'ios/WellChess/Web/wellchess.js?t=' + Date.now();
  document.head.appendChild(s);
})();
