import { readSnapshot } from './dom/reader.js';
import { resolvePosition } from './core/resolve.js';
import { analyze } from './core/analyze.js';
import { poolOf, effectiveElo, thinkTimeMs } from './core/strength.js';
import { detectIncrement } from './core/clock.js';
import { turnOf } from './core/position.js';
import { createTransport } from './engine/bridge.js';
import { Engine } from './engine/engine.js';
import { Overlay } from './ui/overlay.js';
import { Panel } from './ui/panel.js';
import { loadSettings, saveSettings } from './settings.js';
import { Diag, nativeCmd } from './diag.js';
import { bottomColourByClock } from './core/orient.js';
import { clockClasses } from './dom/reader.js';

function start() {
  if (window.__wellchessStarted) return;
  window.__wellchessStarted = true;

  const settings = loadSettings();
  const overlay = new Overlay();
  const st = {
    engine: null, ready: false, key: '', fen: null, plies: null, result: null, info: null,
    baseSec: null, inc: null, prevTurn: null, ownClockBefore: null, disabledShown: false,
  };

  const panel = new Panel(settings, (s, reason, live) => {
    saveSettings(s);
    // The analysis key already contains every setting that changes the hint, so UI-only
    // changes (panel open, drag) must not force a new search: the low model would re-roll its pick.
    if (reason === 'enabled') { if (!s.enabled) st.engine && st.engine.cancelAll(); st.key = ''; }
    if (!live) schedule();
    redraw();
  });
  const diag = new Diag();
  panel.setDiag(diag);

  const transport = createTransport();
  if (transport) {
    st.engine = new Engine(transport);
    const boot = () => {
      const t0 = Date.now();
      return st.engine.init().then(() => {
        nativeCmd('log', { kind: 'engine-ready', detail: `UCI handshake ${Date.now() - t0} ms` });
        st.ready = true; st.key = ''; schedule();
      }).catch((e) => {
        nativeCmd('log', { kind: 'engine-timeout', detail: String(e && e.message || e).slice(0, 120) });
        panel.setStatus('err', 'Движок не ответил — перезапусти приложение');
      });
    };
    boot();
    // Called by the app when the engine WebView was restarted (its process was killed by iOS).
    window.__wellchessEngineReset = () => { st.ready = false; st.engine.reset(); boot(); };
  }

  function currentPool() {
    return settings.pool === 'auto' ? poolOf(st.baseSec) : settings.pool;
  }

  function redraw(snapFlipped) {
    const r = st.result;
    const flipped = snapFlipped ?? st.flipped;
    const show = settings.enabled && r && r.fen === st.fen && !st.paused;
    const arrows = [];
    if (show && r.move) {
      if (r.kind === 'own') {
        arrows.push({ uci: r.move, kind: 'move', label: settings.predict ? '1' : null });
        if (settings.predict) arrows.push({ uci: r.reply, kind: 'reply', label: '2' }, { uci: r.answer, kind: 'answer', label: '3' });
      } else if (settings.predict) {
        arrows.push({ uci: r.move, kind: 'reply', label: '1' }, { uci: r.reply, kind: 'answer', label: '2' });
      }
    }
    overlay.draw({ arrows, flipped, ev: show ? r.eval : null, showArrows: settings.showArrows, showBar: settings.showEvalBar });
  }

  async function run(fen, userColor, clockSec, plies) {
    const pool = currentPool();
    const ctx = {
      fen, userColor, clockSec, plies,
      book: { enabled: settings.book, maxPlies: settings.bookMaxPlies },
      repertoire: settings.repertoire[userColor],
      elo: settings.elo[pool], scaleOffset: settings.scaleOffset[pool],
      incSec: st.inc || 0, pressure: settings.pressure, predict: settings.predict,
    };
    const eff = effectiveElo(ctx.elo, ctx.scaleOffset, clockSec, ctx.pressure);
    st.info = { eff, think: thinkTimeMs(clockSec, ctx.incSec, eff.pressure, ctx.pressure) };
    panel.setResult(null, st.info); // the old hint belongs to the previous position
    panel.setStatus('busy', turnOf(fen) === userColor ? 'Думаю над твоим ходом…' : 'Предсказываю ход соперника…');
    let r;
    st.lastRun = 'анализ идёт';
    try { r = await analyze(st.engine, ctx); } catch (e) { st.lastRun = `анализ упал: ${e && e.message || e}`; diag.error(`analyze: ${e && e.message || e}`); panel.setStatus('err', 'Ошибка движка'); return; }
    if (!r) { st.lastRun = 'анализ вернул пусто (позиция сменилась или ход движка не прошёл проверку)'; return; }
    if (fen !== st.fen) { st.lastRun = 'результат устарел'; return; }
    st.lastRun = r.terminal ? 'нет ходов' : `готово: ${r.san.move || '?'} (${r.plan && r.plan.mode}, глубина ${r.depth})`;
    st.result = { ...r, fen };
    panel.setResult(r, { eff: r.eff, think: r.think });
    panel.setStatus('ok', r.terminal ? 'Нет ходов' : `${r.kind === 'own' ? 'Твой ход' : 'Ход соперника'} · глубина ${r.depth}`);
    redraw();
  }

  let lastError = '';
  function tick() {
    try { tickInner(); } catch (e) {
      const msg = `tick: ${e && e.message || e}`;
      if (msg !== lastError) { lastError = msg; diag.error(msg); }
    }
  }

  // Live trace of the last tick for the Diagnostics section: where the pipeline stopped and why.
  function trace(text) { if (diag.live !== text) { diag.live = text; diag.touch(); } }
  function placementProblem(pieces) {
    const seen = new Set(), dup = [];
    for (const p of pieces) { const k = `${p.file}${p.rank}`; if (seen.has(k)) dup.push(k); seen.add(k); }
    const wk = pieces.filter((p) => p.type === 'wk').length, bk = pieces.filter((p) => p.type === 'bk').length;
    return `дубли ${dup.join(',') || 'нет'}, короли б${wk}/ч${bk}`;
  }

  let onBoard = null;
  function setOnBoard(v) {
    if (v === onBoard) return;
    onBoard = v;
    nativeCmd('board', { on: v });
  }

  function tickInner() {
    overlay.attach();
    panel.attach();
    const snap = readSnapshot();
    setOnBoard(!!snap);
    if (!snap) {
      trace(`доска не найдена (элементов ${document.querySelectorAll('wc-chess-board').length})`);
      overlay.hide(); panel.setStatus('', 'Открой партию на chess.com'); st.key = ''; return;
    }
    const r0 = snap.rect;
    const seen = `доска ${Math.round(r0.width)}px @${Math.round(r0.left)},${Math.round(r0.top)} (из ${snap.boardCount}), фигур ${snap.pieces.length}/${snap.rawPieceCount} (${snap.piecesWhere}${snap.boardInfo ? `: ${snap.boardInfo}` : ''}), ` +
      `низ ${snap.bottomColor} (${snap.flippedBy}), ходов ${snap.hasMoveList ? snap.sans.length : 'нет списка'}${snap.sans.length ? ` [${snap.sans.slice(-4).join(' ')}]` : ''}, ` +
      `подсветка ${snap.highlights.length}, часы ${snap.clockTop ?? '?'}/${snap.clockBottom ?? '?'}`;
    overlay.setRect(snap.rect);
    st.flipped = (snap.flippedBy === 'pieces' || snap.flippedBy === 'coords' || !st.bottomByClock) ? snap.flipped : st.bottomByClock === 'b';
    panel.setPool(currentPool(), settings.pool === 'auto');

    if (!transport) { trace(`${seen} · нет моста к движку`); panel.setStatus('err', 'Движок доступен только в приложении WellChess'); return; }
    if (!settings.enabled) { trace(`${seen} · выключено`); panel.setStatus('', 'Выключено · удерживай кнопку, чтобы включить'); redraw(); return; }
    if (!st.ready) { trace(`${seen} · ждёт движок`); panel.setStatus('busy', 'Запуск Stockfish…'); return; }

    st.paused = snap.browsing;
    if (snap.browsing) { trace(`${seen} · просмотр истории`); panel.setStatus('', 'Просмотр истории · подсказки на паузе'); redraw(); return; }

    const pos = resolvePosition(snap);
    if (pos.error) {
      // Usually a mid-animation frame that the next tick reads correctly; the trace shows it if it persists.
      trace(`${seen} · позиция: ${pos.error} (${placementProblem(snap.pieces)})`);
      return;
    }

    // New game: move list restarted.
    if (pos.plies != null && (pos.plies === 0 || (st.plies != null && pos.plies < st.plies))) {
      if (st.plies !== 0) { st.engine.newGame(); st.baseSec = null; st.inc = null; st.bottomByClock = null; }
    }

    // Orientation: a running clock beats class names (iPhone live games draw on a canvas and mark nothing).
    const cur = { fen: pos.fen, top: snap.clockTop, bottom: snap.clockBottom };
    const byClock = bottomColourByClock(st.clockPrev, cur);
    if (byClock) st.bottomByClock = byClock;
    st.clockPrev = cur;
    const strong = snap.flippedBy === 'pieces' || snap.flippedBy === 'coords';
    const bottom = !strong && st.bottomByClock ? st.bottomByClock : snap.bottomColor;
    const bottomBy = !strong && st.bottomByClock ? 'ход часов' : snap.flippedBy;
    st.flipped = bottom === 'b';
    trace(`${seen} · позиция из ${pos.source}, ход ${turnOf(pos.fen)}, я ${bottom} (${bottomBy}) · ${st.lastRun || 'анализ ещё не запускался'}` +
      (strong ? '' : ` · часы: ${clockClasses(snap.rect) || 'нет'}`));
    st.plies = pos.plies;
    if ((pos.plies == null || pos.plies <= 2) && snap.clockTop != null && snap.clockBottom != null) {
      st.baseSec = Math.max(st.baseSec || 0, snap.clockTop, snap.clockBottom);
    }

    const userColor = bottom;
    const turn = turnOf(pos.fen);
    if (turn === userColor) st.ownClockBefore = snap.clockBottom;
    else if (st.prevTurn === userColor && st.inc == null) {
      const inc = detectIncrement(st.ownClockBefore, snap.clockBottom);
      if (inc != null) st.inc = inc;
    }
    st.prevTurn = turn;

    st.fen = pos.fen;
    const pool = currentPool();
    const key = [pos.fen, userColor, pool, settings.elo[pool], settings.scaleOffset[pool], settings.predict,
      settings.pressure.enabled, settings.pressure.thresholdSec, settings.pressure.maxEloDrop, settings.book, settings.bookMaxPlies, settings.repertoire[userColor].join(',')].join('|');
    if (key !== st.key) {
      st.key = key;
      run(pos.fen, userColor, snap.clockBottom, pos.plies);
    }
    redraw(st.flipped);
  }

  let pending = 0;
  function schedule() {
    if (pending) return;
    pending = setTimeout(() => { pending = 0; tick(); }, 60);
  }
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  setInterval(tick, 400);
  window.addEventListener('scroll', () => { const s = readSnapshot(); if (s) overlay.setRect(s.rect); }, { passive: true, capture: true });
  tick();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
