import { readSnapshot, findBoard, clockClasses } from './dom/reader.js';
import { resolvePosition } from './core/resolve.js';
import { analyze, prepare } from './core/analyze.js';
import { poolOf, effectiveElo, thinkTimeMs } from './core/strength.js';
import { detectIncrement, startingClock } from './core/clock.js';
import { turnOf, isSameGame, replay } from './core/position.js';
import { restoreGame, readStored, storeGame } from './core/session.js';
import { createTransport } from './engine/bridge.js';
import { Engine } from './engine/engine.js';
import { Overlay } from './ui/overlay.js';
import { RemoteOverlay, RemotePanel } from './remote.js';
import { sendTo } from './link.js';
import { setArrowTheme } from './ui/arrows.js';
import { paceOf } from './core/pace.js';
import { Panel } from './ui/panel.js';
import { loadSettings, sanitize, saveSettings } from './settings.js';
import { Diag, nativeCmd } from './diag.js';
import { bottomColourByClock } from './core/orient.js';
import { terminalEval, winChance } from './core/review.js';
import { findThreat } from './core/threat.js';
import { loadGames, saveGames, recordGame } from './core/games.js';
import { mergeGames } from './core/backup.js';
import { spokenMove } from './core/speech.js';
import { whitePov } from './core/uci.js';
import { alternativeArrow } from './core/alternative.js';
import { explainMove, pieceAt } from './core/explain.js';
import { OPENING_PLIES, habitAt, openingSteps, siteGames } from './core/explorer.js';
import { eachGame, makeGame, packGame, positionView, viewArrows, viewMark } from './core/moments.js';
import { INSTANT, REVIEW_MS } from './config/strength.js';

const TICK_MS = 60;
const FRAME_MS = 8;   // the site updates the pieces, the highlight and the move list one after another

function start() {
  if (window.__wellchessStarted) return;
  window.__wellchessStarted = true;

  const settings = loadSettings();
  setArrowTheme(settings.arrowColor, settings.arrowSize);
  // The app sets this when the panel and the arrows belong in the surface window, the one screen
  // recordings do not see. The page then draws nothing itself and sends what to draw instead.
  const ghost = !!window.__wellchessGhost;
  const overlay = ghost ? new RemoteOverlay() : new Overlay();
  const st = {
    engine: null, ready: false, key: '', fen: null, plies: null, history: null, result: null, info: null,
    baseSec: null, inc: null, prevTurn: null, ownClockBefore: null, bottomByClock: null,
    side: null,               // the user's own answer to "which side am I" for this game, null = detect
    pool: null,               // the same for the format: 'bullet' | 'blitz' | 'rapid', null = by the starting clock
    promises: new Map(),      // premoves already shown: the hint repeats them instead of changing its mind
    strengthKey: '', lastEval: null, stored: '', failures: 0,
    evals: new Map(),         // fen -> white-POV evaluation, for the live review
    pos: null, game: null, review: null, announced: '', // game: the current one for the review (core/moments.js)
    threat: null,             // {fen, found: {uci, san, gain} | null} for the current position
    gameId: null, games: loadGames(),
    clocks: [],               // first clock reading after each move, for the time per move
    runId: 0, busy: 0,        // id of the running analysis, 0 when the engine is free
    reveal: null,             // {fen, level}: how much of a hidden hint the user asked for
    habitsReady: false,       // the journal has been replayed for showHabit()
    coach: null, coachKey: '', // reasons for the current move
    view: null, viewKey: '',  // earlier position on the board: its review
  };

  const panel = new (ghost ? RemotePanel : Panel)(settings, (s, reason, live) => {
    if (reason === 'clear-games') { st.games = []; st.gameId = null; saveGames([]); panel.setGames([]); return; }
    saveSettings(s);
    setArrowTheme(s.arrowColor, s.arrowSize);
    if (reason === 'threats') { showThreat(); if (st.result && st.result.fen === st.fen && st.result.kind === 'own') backfill(st.key, true); }
    // The analysis key already contains every setting that changes the hint, so UI-only
    // changes (panel open, drag) must not force a new search: the low model would re-roll its pick.
    if (reason === 'voice' && s.voice) speak('voice on'); // iOS allows speech only after a tap
    if (reason === 'enabled') { if (!s.enabled) st.engine && st.engine.cancelAll(); st.key = ''; }
    if (!live) schedule();
    redraw();
  }, {
    side: (side) => { st.side = side; st.key = ''; schedule(); },
    pool: (pool) => { st.pool = pool; schedule(); },
    reveal: () => { st.reveal = { fen: st.fen, level: hintLevel() + 1 }; redraw(); },
    restore,
  });
  const diag = new Diag();
  panel.setDiag(diag);
  panel.setGames(st.games);

  const transport = createTransport();
  let boot = null;
  if (transport) {
    st.engine = new Engine(transport);
    boot = () => {
      const t0 = Date.now();
      return st.engine.init().then(() => {
        nativeCmd('log', { kind: 'engine-ready', detail: `UCI handshake ${Date.now() - t0} ms` });
        st.ready = true; st.key = ''; schedule();
      }).catch((e) => {
        nativeCmd('log', { kind: 'engine-timeout', detail: String(e && e.message || e).slice(0, 120) });
        panel.setStatus('err', 'Engine did not respond. Restart the app');
      });
    };
    boot();
    // Called by the app when the engine WebView was restarted (its process was killed by iOS).
    window.__wellchessEngineReset = () => { st.ready = false; st.engine.reset(); boot(); };
  }

  function currentPool() {
    return st.pool || poolOf(st.baseSec);
  }

  /** 0 nothing, 1 the piece to move, 2 the whole move. */
  function hintLevel() {
    const base = { tap: 0, piece: 1, arrow: 2 }[settings.hint];
    return Math.min(2, st.reveal && st.reveal.fen === st.fen ? Math.max(base, st.reveal.level) : base);
  }

  /** Reasons for the hinted move; recomputed only when the move, its evaluation or the threat changes. */
  function updateCoach() {
    const r = st.result;
    const own = r && r.fen === st.fen && r.kind === 'own' && r.move;
    const threat = own ? threatNow() : null;
    const key = own ? [st.fen, r.move, r.moveEval ? 1 : 0, threat ? threat.uci : ''].join('|') : '';
    if (key !== st.coachKey) {
      st.coachKey = key;
      const s = own && turnOf(st.fen) === 'b' ? -1 : 1;
      const ev = own && r.moveEval;
      const line = ev ? (ev.mate != null ? { mate: ev.mate * s, cp: null } : { mate: null, cp: ev.cp * s }) : null;
      st.coach = own ? { reasons: explainMove(st.fen, r.move, { line, threat, plies: st.plies, planned: !!r.repertoire }), piece: pieceAt(st.fen, r.move.slice(0, 2)), from: r.move.slice(0, 2) } : null;
    }
    panel.setCoach(hintLevel(), st.coach);
  }

  function drawView() {
    const v = st.view;
    overlay.draw({ theme: `${settings.arrowColor} ${settings.arrowSize}`, arrows: viewArrows(v), mark: settings.marks ? viewMark(v) : null, flipped: st.flipped, ev: v.ev, showArrows: settings.showArrows, showBar: settings.showEvalBar });
  }

  /** Settings are replaced, games are added; the page starts again with them. */
  function restore(backup) {
    saveSettings(sanitize(backup.settings));
    saveGames(mergeGames(st.games, backup.games));
    location.reload();
  }

  /** White-POV evaluation with the engine's move, or null when a newer search took over. */
  async function evaluate(fen, history, ms) {
    const over = terminalEval(fen);
    if (over) return over;
    const r = await st.engine.search(fen, { mode: 'full', multiPv: 1, movetime: ms }, null, history);
    return r.stale || !r.lines[0] ? null : { ...whitePov(r.lines[0], turnOf(fen)), best: r.lines[0].pv[0] };
  }

  function redraw(snapFlipped) {
    if (settings.enabled && st.view) { drawView(); return; }
    updateCoach();
    const level = hintLevel();
    const r = st.result;
    const flipped = snapFlipped ?? st.flipped;
    const show = settings.enabled && r && r.fen === st.fen && !st.paused;
    const arrows = [];
    if (show && r.move) {
      if (r.kind === 'own') {
        if (level === 2) arrows.push({ uci: r.move, kind: 'move', label: settings.predict ? '1' : null });
        if (level === 2 && settings.predict) arrows.push({ uci: r.reply, kind: 'reply', label: '2' }, { uci: r.answer, kind: 'answer', label: '3' });
        if (level === 2 && settings.altArrow) arrows.push({ uci: alternativeArrow(r, panel.habit, arrows.map((a) => a.uci)), kind: 'alt', label: null });
      } else if (settings.predict) {
        arrows.push({ uci: r.move, kind: 'reply', label: '1' });
        if (level === 2) arrows.push({ uci: r.reply, kind: r.premove && !r.premove.safe ? 'risky' : 'answer', label: '2' });
      }
    }
    overlay.draw({ theme: `${settings.arrowColor} ${settings.arrowSize}`, arrows, mark: lastMark(), threat: show && threatNow() ? threatNow().uci : null,
      nudge: show && r.kind === 'own' && r.move && level === 1 ? r.move.slice(0, 2) : null, flipped, ev: show ? r.eval || st.lastEval : null, showArrows: settings.showArrows, showBar: settings.showEvalBar });
  }

  function speak(text) {
    if (!window.speechSynthesis) return;
    const u = new SpeechSynthesisUtterance(text);
    u.lang = 'en-US';
    speechSynthesis.cancel();
    speechSynthesis.speak(u);
  }

  /** Tells the user once per position that their hint is ready. */
  function announce(res, fen) {
    if (res.kind !== 'own' || !res.san || !res.san.move || st.announced === fen) return;
    st.announced = fen;
    if (settings.voice) speak(hintLevel() === 2 ? spokenMove(res.san.move) : 'hint ready');
    if (settings.haptic) nativeCmd('haptic');
  }

  function lastMove() {
    const moves = st.review && st.pos && st.review.fen === st.fen ? st.review.moves : [];
    const m = moves[moves.length - 1];
    return m && m.ply === st.pos.plies ? m : null;
  }
  function lastMark() {
    const m = settings.enabled && settings.marks && !st.paused ? lastMove() : null;
    return m && m.mark ? { sq: st.pos.history[m.ply - 1].slice(2, 4), text: m.mark } : null;
  }

  function threatNow() { return settings.threats && st.threat && st.threat.fen === st.fen ? st.threat.found : null; }
  function showThreat() { panel.setThreat(st.view ? null : threatNow()); }

  /** Warns about a move that has cost the user chances in this opening position before. */
  function showHabit() {
    const p = st.pos, side = st.flipped ? 'b' : 'w';
    const now = st.habitsReady && p && p.history && p.plies < OPENING_PLIES && turnOf(p.fen) === side;
    panel.setHabit(now ? habitAt(st.games, side, p.fen, st.gameId) : null);
  }

  function updateReview() {
    const p = st.pos;
    if (!p || !p.fens) { st.review = null; st.game = null; panel.setGame(null); return; }
    const side = st.flipped ? 'b' : 'w';
    if (st.gameId == null) st.gameId = Date.now();
    st.game = makeGame({ id: st.gameId, side, played: p.played, history: p.history, fens: p.fens }, p.fens.map((f) => st.evals.get(f)));
    st.review = { ...st.game.review, fen: p.fen };
    panel.setGame(st.game);
    const games = recordGame(st.games, st.gameId, side, st.review, () => ({ opening: st.game.opening, ...packGame(st.game) }));
    if (games !== st.games) { st.games = games; saveGames(games); panel.setGames(games); }
  }

  /** While the engine is free, evaluate positions of this game that have no evaluation yet, newest first. */
  async function backfill(key, own) {
    if (own && settings.threats && st.threat?.fen !== st.fen) {
      const fen = st.fen;
      await evaluateNext(key); // the current position first: a threat is measured against it
      const ev = st.evals.get(fen);
      if (st.key !== key || !ev) return;
      let found = null;
      try { found = terminalEval(fen) ? null : await findThreat(st.engine, fen, ev); } catch { return; }
      if (found === undefined || st.key !== key) return;
      st.threat = { fen, found };
      showThreat();
      redraw();
    }
    while (await evaluateNext(key));
  }

  /** Evaluates one position; false when there is nothing left or a new analysis took over. */
  async function evaluateNext(key) {
    if (st.key === key && settings.enabled && st.pos && st.pos.fens) {
      const { fens, history } = st.pos;
      let ply = fens.length - 1;
      while (ply >= 0 && st.evals.has(fens[ply])) ply--;
      if (ply < 0) return false;
      const fen = fens[ply];
      let ev;
      try { ev = await evaluate(fen, history.slice(0, ply), REVIEW_MS); } catch { return false; }
      if (!ev) return false; // a new move came: its analysis has priority
      st.evals.set(fen, ev);
      updateReview();
      st.viewKey = ''; // the browsed position may be the one just evaluated
      if (st.view) schedule(); else redraw();
      return true;
    }
    return false;
  }

  async function run({ fen, history, plies }, userColor, clockSec) {
    const pool = currentPool();
    const ctx = {
      fen, history, userColor, clockSec, plies, promises: st.promises,
      book: { enabled: settings.book, maxPlies: settings.bookMaxPlies },
      repertoire: settings.repertoire[userColor],
      elo: settings.elo[pool], scaleOffset: settings.scaleOffset[pool],
      incSec: st.inc || 0, pressure: settings.pressure, predict: settings.predict, instant: settings.instant,
    };
    const eff = effectiveElo(ctx.elo, ctx.scaleOffset, clockSec, ctx.pressure);
    st.info = { eff, think: thinkTimeMs(clockSec, ctx.incSec, eff.pressure, ctx.pressure) };
    if (settings.instant) st.info.think = Math.min(st.info.think, INSTANT.moveMs);
    const own = turnOf(fen) === userColor, prev = st.result;
    // The user played the hint: its forecast already names the opponent's move while the new analysis runs.
    const expected = !own && settings.predict && prev && prev.kind === 'own' && prev.move === history?.at(-1) && st.pos.fens?.at(-2) === prev.fen ? prev.san.reply : null;
    panel.setResult(null, { ...st.info, pending: { own, guess: expected && `${turnOf(fen) === 'b' ? '…' : ''}${expected}` } }); // the old hint belongs to the previous position
    panel.setStatus('busy', own ? 'Thinking about your move…' : 'Predicting opponent\'s move…');
    let r;
    st.lastRun = 'analysis running';
    const id = ++st.runId; // a newer run for the same position must keep its own busy flag
    st.busy = id;
    const show = (res) => {
      if (fen !== st.fen) return;
      if (res.eval) st.lastEval = res.eval;
      st.result = { ...res, fen };
      panel.setResult(res, { eff: res.eff, think: res.think });
      announce(res, fen);
      redraw();
    };
    try { r = await analyze(st.engine, ctx, show); } catch (e) {
      const msg = `${e && e.message || e}`;
      if (st.busy === id) st.busy = 0;
      st.lastRun = `analysis failed: ${msg}`;
      if (fen === st.fen) panel.setResult(null, st.info);
      diag.error(`analyze: ${msg}`);
      const retry = st.failures++ < 2; // a broken engine must not restart forever
      panel.setStatus('err', retry ? 'Engine stuck, restarting…' : 'Engine not responding. Restart the app');
      if (retry) { st.ready = false; if (!nativeCmd('restartEngine')) { st.engine.reset(); boot(); } }
      return;
    }
    if (st.busy === id) st.busy = 0;
    if (!r) { st.lastRun = 'analysis returned nothing (position changed or the engine move failed validation)'; return; }
    if (fen !== st.fen) { st.lastRun = 'result outdated'; return; }
    st.lastRun = r.terminal ? 'no moves' : `done: ${r.san.move || '?'} (${r.plan && r.plan.mode}, depth ${r.depth})`;
    st.failures = 0;
    show(r);
    st.doneStatus = ['ok', r.terminal ? 'No legal moves' : `${r.kind === 'own' ? 'Your move' : 'Opponent\'s move'} · depth ${r.depth}`];
    panel.setStatus(...st.doneStatus);
    const key = st.key;
    if (settings.instant && r.kind === 'opponent' && !r.terminal) {
      try { if (await prepare(st.engine, ctx) == null) return; } catch (e) { diag.error(`prepare: ${e && e.message || e}`); }
      if (key !== st.key) return;
    }
    backfill(key, r.kind === 'own');
  }

  let lastError = '';
  function tick() {
    try { tickInner(); } catch (e) {
      const msg = `tick: ${e && e.message || e}`;
      if (msg !== lastError) { lastError = msg; diag.error(msg); }
    }
  }

  // Live trace of the last tick for the Diagnostics section: where the pipeline stopped and why.
  function trace(text) {
    if (diag.live === text) return;
    diag.live = text;
    diag.touch();
    if (panel.setLive) panel.setLive(text); // the surface window has its own Diag and cannot see this one
  }

  function resetGame() {
    Object.assign(st, { baseSec: null, inc: null, bottomByClock: null, side: null, pool: null, clockPrev: null, prevTurn: null, ownClockBefore: null, lastEval: null, threat: null, gameId: null, reveal: null, clocks: [] });
    st.promises.clear();
    st.evals.clear();
    panel.setSide(null, null);
  }
  function placementProblem(pieces) {
    const seen = new Set(), dup = [];
    for (const p of pieces) { const k = `${p.file}${p.rank}`; if (seen.has(k)) dup.push(k); seen.add(k); }
    const wk = pieces.filter((p) => p.type === 'wk').length, bk = pieces.filter((p) => p.type === 'bk').length;
    return `duplicates ${dup.join(',') || 'none'}, kings w${wk}/b${bk}`;
  }

  let onBoard = null;
  function setOnBoard(v) {
    if (v === onBoard) return;
    onBoard = v;
    nativeCmd('board', { on: v });
  }

  function tickInner() {
    if (document.hidden) return;
    overlay.attach();
    panel.attach();
    const snap = readSnapshot();
    setOnBoard(!!snap);
    if (!snap) {
      trace(`board not found (elements: ${document.querySelectorAll('wc-chess-board').length})`);
      overlay.hide(); panel.setStatus('', 'Open a game on chess.com'); st.key = ''; return;
    }
    const r0 = snap.rect;
    const seen = `board ${Math.round(r0.width)}px @${Math.round(r0.left)},${Math.round(r0.top)} (of ${snap.boardCount}), pieces ${snap.pieces.length}/${snap.rawPieceCount} (${snap.piecesWhere}${snap.boardInfo ? `: ${snap.boardInfo}` : ''}), ` +
      `bottom ${snap.bottomColor} (${snap.flippedBy}), moves ${snap.hasMoveList ? snap.sans.length : 'no list'}${snap.sans.length ? ` [${snap.sans.slice(-4).join(' ')}]` : ''}, ` +
      `highlights ${snap.highlights.length}, clocks ${snap.clockTop ?? '?'}/${snap.clockBottom ?? '?'}`;
    overlay.setRect(snap.rect);
    panel.setFloor(snap.floor);
    st.flipped = st.side ? st.side === 'b' : (snap.flippedBy === 'pieces' || snap.flippedBy === 'coords' || !st.bottomByClock) ? snap.flipped : st.bottomByClock === 'b';
    panel.setPool(currentPool(), st.pool ? 'manual' : st.baseSec ? 'clock' : 'none');

    if (!transport) { trace(`${seen} · no engine bridge`); panel.setStatus('err', 'Engine only works inside the WellChess app'); return; }
    if (!settings.enabled) { trace(`${seen} · off`); panel.setStatus('', 'Off · hold the button to turn on'); redraw(); return; }
    if (!st.ready) { trace(`${seen} · waiting for engine`); panel.setStatus('busy', 'Starting Stockfish…'); return; }

    st.paused = snap.browsing;
    if (snap.browsing) {
      trace(`${seen} · browsing move ${snap.browsePly}`);
      const same = st.game && st.pos && st.pos.fens && replay(snap.sans)?.fen === st.pos.fen;
      if (same && st.viewKey !== `${st.pos.fen}|${snap.browsePly}`) {
        st.viewKey = `${st.pos.fen}|${snap.browsePly}`;
        st.view = positionView(st.game, snap.browsePly);
        panel.setView(st.view);
        showThreat();
      } else if (!same) { st.view = null; st.viewKey = ''; panel.setView(null); }
      panel.setStatus('', same ? 'Reviewing an earlier move' : 'Browsing history · hints paused');
      redraw();
      return;
    }
    if (st.view) { st.view = null; st.viewKey = ''; panel.setView(null); showThreat(); if (st.doneStatus && !st.busy) panel.setStatus(...st.doneStatus); }

    const pos = resolvePosition(snap);
    if (pos.error) {
      // Usually a mid-animation frame that the next tick reads correctly; the trace shows it if it persists.
      trace(`${seen} · position: ${pos.error} (${placementProblem(snap.pieces)})`);
      return;
    }

    // The pieces can move before the move list does: such a position is read once more, the list also knows castling and en passant.
    if (pos.source === 'board' && st.history && st.history.length && st.looseFen !== pos.fen) { st.looseFen = pos.fen; schedule(); return; }

    // A different game (a takeback of a few moves is still the same one).
    if (pos.history) {
      // After a page reload the list can be empty for a moment before the moves appear.
      if (!st.history || (!st.history.length && pos.plies)) {
        const saved = pos.plies ? restoreGame(readStored(), location.pathname, pos.history) : null;
        if (saved) Object.assign(st, saved);
        else if (!st.history) st.engine.newGame();
      } else if (st.history !== pos.history && !isSameGame(st.history, pos.history)) {
        st.engine.newGame();
        resetGame();
      }
      st.history = pos.history;
    }

    // Orientation: a running clock beats class names (iPhone live games draw on a canvas and mark nothing).
    const cur = { fen: pos.fen, top: snap.clockTop, bottom: snap.clockBottom };
    const byClock = bottomColourByClock(st.clockPrev, cur);
    if (byClock) st.bottomByClock = byClock;
    st.clockPrev = cur;
    const strong = snap.flippedBy === 'pieces' || snap.flippedBy === 'coords';
    const bottom = st.side || (!strong && st.bottomByClock ? st.bottomByClock : snap.bottomColor);
    const bottomBy = st.side ? 'set manually' : !strong && st.bottomByClock ? 'running clock' : snap.flippedBy;
    panel.setSide(st.side, bottom, !st.side && bottomBy === 'class');
    st.flipped = bottom === 'b';
    trace(`${seen} · position from ${pos.source}, turn ${turnOf(pos.fen)}, me ${bottom} (${bottomBy}) · ${st.lastRun || 'analysis not started yet'}` +
      (strong || !panel.diagOpen ? '' : ` · clocks: ${clockClasses(snap.rect) || 'none'}`));
    st.plies = pos.plies;
    if (!st.pos || st.pos.fen !== pos.fen || st.pos.fens !== pos.fens) { st.pos = pos; st.fen = pos.fen; updateReview(); showThreat(); showHabit(); panel.setOpening(st.game ? st.game.opening : null); }
    if ((pos.plies == null || pos.plies <= 2) && snap.clockTop != null && snap.clockBottom != null) {
      st.baseSec = startingClock(st.baseSec, pos.plies, snap.clockTop, snap.clockBottom);
    }

    const userColor = bottom;
    const turn = turnOf(pos.fen);
    if (turn === userColor) st.ownClockBefore = snap.clockBottom;
    else if (st.prevTurn === userColor && st.inc == null) {
      const inc = detectIncrement(st.ownClockBefore, snap.clockBottom);
      if (inc != null) st.inc = inc;
    }
    st.prevTurn = turn;
    if (pos.plies != null && st.clocks.at(-1)?.ply !== pos.plies) {
      st.clocks = [...st.clocks.filter((c) => c.ply < pos.plies), { ply: pos.plies, top: snap.clockTop, bottom: snap.clockBottom, mine: turn === userColor }];
      panel.setPace(paceOf(st.clocks, st.inc));
    }

    st.fen = pos.fen;
    if (pos.plies) {
      const facts = { path: location.pathname, history: pos.history, baseSec: st.baseSec, inc: st.inc, bottomByClock: st.bottomByClock, side: st.side, pool: st.pool, gameId: st.gameId };
      const text = JSON.stringify(facts);
      if (text !== st.stored) { st.stored = text; storeGame(facts); }
    }
    const pool = currentPool();
    const strengthKey = [userColor, pool, settings.elo[pool], settings.scaleOffset[pool], settings.predict, settings.instant,
      settings.pressure.enabled, settings.pressure.thresholdSec, settings.pressure.maxEloDrop, settings.book, settings.bookMaxPlies, settings.repertoire[userColor].join(',')].join('|');
    if (strengthKey !== st.strengthKey) { st.strengthKey = strengthKey; st.promises.clear(); }
    const key = `${pos.fen}|${strengthKey}`;
    if (key !== st.key) {
      st.key = key;
      run(pos, userColor, snap.clockBottom);
    }
    redraw(st.flipped);
  }

  // The journal is replayed in small steps once, so that looking up a habit is instant later.
  eachGame(siteGames(st.games), openingSteps).then(() => { st.habitsReady = true; if (st.pos) { showHabit(); redraw(); } });

  // Changes of the page are read at once, but not more often than every TICK_MS while they keep coming.
  let pending = 0, ticked = 0;
  function schedule() {
    if (pending) return;
    pending = setTimeout(() => { pending = 0; ticked = performance.now(); tick(); }, Math.max(FRAME_MS, TICK_MS - (performance.now() - ticked)));
  }
  // The surface window is click-through where nothing of ours is drawn, so the page keeps the focus
  // and the keys with it. The panel itself lives in the other window, which is told which key it was.
  if (ghost) {
    window.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || e.repeat) return;
      if (!['KeyH', 'KeyW', 'KeyS', 'KeyG'].includes(e.code)) return;
      e.preventDefault();
      e.stopPropagation();
      sendTo('wcSurface', { m: 'key', code: e.code });
    }, true);
  }
  new MutationObserver(schedule).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
  setInterval(tick, 400);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) schedule(); });
  window.addEventListener('scroll', () => { const b = findBoard(); if (b) overlay.setRect(b.getBoundingClientRect()); }, { passive: true, capture: true });
  tick();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start, { once: true });
else start();
