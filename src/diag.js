// Diagnostics: native app events (page loads, iOS process kills, memory warnings) plus errors of this
// script, shown in the panel so the user can screenshot what happened before a page restart.

const native = () => (window.webkit && window.webkit.messageHandlers && window.webkit.messageHandlers.wcNative) || null;

export function nativeCmd(cmd, extra = {}) {
  const h = native();
  if (h) h.postMessage({ cmd, ...extra });
  return !!h;
}

const KIND_TEXT = {
  launch: 'запуск приложения',
  load: 'загрузка страницы',
  'site-reload': 'сайт сам перезагрузил страницу',
  'back-forward': 'переход назад/вперёд (жест)',
  popup: 'сайт открыл новое окно',
  killed: 'iOS выгрузил страницу (память)',
  memory: 'предупреждение iOS о памяти',
  'engine-killed': 'iOS выгрузил движок',
  'engine-error': 'ошибка движка',
  'load-failed': 'ошибка загрузки',
  reload: 'перезагрузка',
  'safe-mode': 'загрузка без WellChess',
  'js-error': 'ошибка скрипта',
  'engine-paused': 'движок выгружен на 8 с, чтобы освободить память',
  adblock: 'блокировка рекламы',
  'engine-probe': 'проверка движка',
  'engine-ready': 'движок готов',
  'engine-timeout': 'движок не ответил',
  'adblock-failed': 'блокировка рекламы не включилась',
};

export class Diag {
  constructor() {
    this.nativeEvents = [];
    this.errors = [];
    this.listeners = new Set();
    this.nativeState = null; // { adblock: bool } once the app answers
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
        return { time, kind: e.kind, text: KIND_TEXT[e.kind] || e.kind, detail: e.detail || '', bad: ['killed', 'site-reload', 'engine-killed', 'js-error', 'load-failed', 'memory', 'adblock-failed', 'engine-timeout', 'engine-error'].includes(e.kind) };
      });
  }

  clear() { this.errors = []; this.nativeEvents = []; nativeCmd('clearLog'); this._emit(); }
}
