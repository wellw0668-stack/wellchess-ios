// Messages between the two surfaces of the app when the hints are drawn outside the captured window:
// the page on chess.com (board reading, engine, decisions) and the surface document (panel, arrows),
// which lives in a window the system keeps out of screen recordings.
//
// Nothing goes directly between them: each posts to the app, and the app hands the message to the other
// one. The page never loads the surface and the surface never touches chess.com.

import { nativeHandler } from './native.js';

/** name: 'wcSurface' (page -> surface) or 'wcPage' (surface -> page). */
export function sendTo(name, message) {
  const h = nativeHandler(name);
  if (h) h.postMessage(message);
  return !!h;
}

/** fn: the global the app calls with each incoming message, '__wellchessSurface' or '__wellchessPage'. */
export function receiveAt(fn, handle) {
  window[fn] = (message) => {
    if (!message || typeof message !== 'object') return;
    try { handle(message); } catch (e) { console.error('[WellChess]', e); }
  };
}
