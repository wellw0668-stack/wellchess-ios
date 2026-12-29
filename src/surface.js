// The surface document: everything WellChess draws - the panel, the floating button, the arrows and
// the evaluation bar - rendered in a window of its own that the system leaves out of screen
// recordings. It reads no chess.com page and runs no engine; the page sends it what to show and it
// sends back what the user did.
//
// Loaded by the app as surface.html, over a transparent background, in a window the size of the page.

import { Overlay } from './ui/overlay.js';
import { Panel } from './ui/panel.js';
import { Diag, nativeCmd } from './diag.js';
import { setArrowTheme } from './ui/arrows.js';
import { sanitize } from './settings.js';
import { receiveAt, sendTo } from './link.js';

const RECTS_MS = 200; // how often the shapes the user can touch are reported to the app

function start() {
  if (window.__wellchessSurfaceStarted) return;
  window.__wellchessSurfaceStarted = true;

  // Two windows, because one cannot both paint everywhere and take clicks in a few places: the arrows
  // window is click-through over the whole board, the panel window takes clicks exactly where the panel
  // and the button are. On iOS the parts share one web view and `part` is absent.
  const part = new URLSearchParams(location.search).get('part') || 'both';
  const wantsOverlay = part === 'arrows' || part === 'both';
  const wantsPanel = part === 'panel' || part === 'both';

  const overlay = wantsOverlay ? new Overlay() : null;
  if (overlay) overlay.attach();

  let panel = null;
  let live = '';
  const diag = new Diag();

  function build(settings) {
    if (panel || !wantsPanel) return;
    const s = sanitize(settings);
    setArrowTheme(s.arrowColor, s.arrowSize);
    panel = new Panel(s, (next, reason, liveDrag) => {
      setArrowTheme(next.arrowColor, next.arrowSize);
      sendTo('wcPage', { m: 'change', settings: next, reason, live: !!liveDrag });
      report();
    }, {
      side: (side) => sendTo('wcPage', { m: 'side', side }),
      pool: (pool) => sendTo('wcPage', { m: 'pool', pool }),
      reveal: () => sendTo('wcPage', { m: 'reveal' }),
      restore: (backup) => sendTo('wcPage', { m: 'restore', backup }),
    });
    panel.setDiag(diag);
    panel.attach();
    report();
  }

  /** What the page needs to know about the panel's own state. */
  function report() {
    if (!panel) return;
    sendTo('wcPage', { m: 'state', diagOpen: panel.diagOpen });
  }

  // The window is click-through except over these: the app turns clicks on for them and off again.
  let rectsKey = '';
  function reportRects() {
    if (!wantsPanel) return;
    const rects = [];
    if (panel) {
      for (const sel of ['.fab', '.mini', '.panel']) {
        const el = panel.$(sel);
        if (!el) continue;
        const style = getComputedStyle(el);
        if (style.display === 'none' || style.visibility === 'hidden' || +style.opacity === 0) continue;
        const r = el.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) continue;
        // The corner radius travels with the shape: the window is cut to it, so a round button stays round.
        const radius = style.borderRadius.endsWith('%')
          ? Math.min(r.width, r.height) / 2
          : Math.min(parseFloat(style.borderRadius) || 0, Math.min(r.width, r.height) / 2);
        rects.push({ x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), r: Math.round(radius) });
      }
    }
    const key = JSON.stringify(rects);
    if (key === rectsKey) return;
    rectsKey = key;
    nativeCmd('rects', { rects });
  }
  setInterval(reportRects, RECTS_MS);

  receiveAt('__wellchessSurface', (msg) => {
    switch (msg.m) {
      case 'init':
        build(msg.settings);
        break;
      case 'rect':
        if (overlay) overlay.setRect(msg.rect);
        break;
      case 'hide':
        if (overlay) overlay.hide();
        break;
      case 'draw':
        if (overlay) overlay.draw(msg.payload);
        break;
      case 'key':
        if (panel) panel.hotkey(msg.code);
        break;
      case 'panel': {
        if (!wantsPanel) return;
        if (!panel || typeof msg.f !== 'string') return;
        if (msg.f === 'setLive') { live = String(msg.a && msg.a[0] || ''); diag.live = live; diag.touch(); return; }
        const fn = panel[msg.f];
        if (typeof fn === 'function') fn.apply(panel, msg.a || []);
        report();
        break;
      }
      default: break;
    }
  });

  // The page may have been ready first; ask it to send the settings again.
  sendTo('wcPage', { m: 'ready' });
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
