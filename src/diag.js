// Diagnostics: native app events (page loads, process kills, memory warnings) plus errors of this
// script, shown in the panel so the user can screenshot what happened before a page restart.

import { nativeHandler, platform } from './native.js';

export function nativeCmd(cmd, extra = {}) {
  const h = nativeHandler('wcNative');
  if (h) h.postMessage({ cmd, ...extra });
  return !!h;
}

const KIND_TEXT = {
  launch: 'app launched',
  load: 'page loaded',
  'site-reload': 'site reloaded the page itself',
  'back-forward': 'back/forward navigation (gesture)',
  popup: 'site opened a new window',
  killed: 'iOS unloaded the page (memory)',
  memory: 'iOS memory warning',
  'engine-killed': 'iOS unloaded the engine',
  'engine-error': 'engine error',
  'load-failed': 'load failed',
  reload: 'reload',
  'safe-mode': 'loaded without WellChess',
  'js-error': 'script error',
  'engine-paused': 'engine unloaded, restarting',
  adblock: 'ad blocking',
  'engine-probe': 'engine check',
  'engine-ready': 'engine ready',
  'engine-timeout': 'engine did not respond',
  'adblock-failed': 'ad blocking failed to start',
  ghost: 'hiding from capture',
  'ghost-failed': 'this system cannot hide the window from capture',
  capture: 'screen recording or mirroring',
};

// The same events on Windows have other causes.
const WINDOWS_TEXT = { killed: 'page process crashed', 'engine-killed': 'engine process crashed' };

export class Diag {
  constructor() {
    this.nativeEvents = [];
    this.errors = [];
    this.listeners = new Set();
    this.nativeState = null; // { adblock, ghost, ghostAvailable, capture } once the app answers
    window.__wellchessNativeLog = (events, state) => {
      if (Array.isArray(events)) this.nativeEvents = events;
      if (state && typeof state === 'object') this.nativeState = state;
      this._emit();
    };
    // No global error listeners: the window is shared with chess.com's scripts, whose own errors would
    // flood the log. This script reports its errors explicitly through error().
    this.live = '';
    nativeCmd('hello'); // asks the app for the stored log
  }

  /** Live state changed (rendered only while the Diagnostics section is open). */
  touch() { this._emit(); }

  error(msg) {
    this.errors.push({ t: Date.now(), kind: 'js-error', detail: String(msg).slice(0, 200) });
    if (this.errors.length > 20) this.errors.shift();
    this._emit();
  }

  onChange(fn) { this.listeners.add(fn); }
  _emit() { for (const fn of this.listeners) fn(); }

  /** Merged, newest first, as display lines. */
  lines(limit = 14) {
    return [...this.nativeEvents, ...this.errors]
      .filter((e) => e && Number.isFinite(e.t))
      .sort((a, b) => b.t - a.t)
      .slice(0, limit)
      .map((e) => {
        const d = new Date(e.t);
        const time = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:${String(d.getSeconds()).padStart(2, '0')}`;
        return { time, kind: e.kind, text: (platform() === 'windows' && WINDOWS_TEXT[e.kind]) || KIND_TEXT[e.kind] || e.kind, detail: e.detail || '', bad: ['killed', 'site-reload', 'engine-killed', 'js-error', 'load-failed', 'memory', 'adblock-failed', 'engine-timeout', 'engine-error'].includes(e.kind) };
      });
  }

  clear() { this.errors = []; this.nativeEvents = []; nativeCmd('clearLog'); this._emit(); }
}
