import { test } from 'node:test';
import assert from 'node:assert/strict';
import { placementFromPieces, replay, normalizeSan, fenFromPlacement, uciToSan } from '../src/core/position.js';
import { resolvePosition, START_PLACEMENT } from '../src/core/resolve.js';
import { parseClock, detectIncrement, startingClock } from '../src/core/clock.js';
import { parseInfo, parseBestmove, scoreValue, collectLines, whitePov, evalBarFraction, formatEval } from '../src/core/uci.js';
import { pressureOf, effectiveElo, searchPlan, thinkTimeMs, poolOf, lowLevelForElo } from '../src/core/strength.js';
import { pickLowModel } from '../src/core/select.js';
import { openingPreview } from '../src/core/repertoire.js';
import { REPERTOIRE } from '../src/config/repertoire.js';
import { nativeHandler, platform } from '../src/native.js';
import { DEFAULT_PRESSURE } from '../src/config/strength.js';

// Pieces exactly as read from chess.com on 2026-12-26 (start position, class "piece wp square-52").
const START_CLASSES = ['br square-88','bn square-78','bb square-68','bk square-58','bq square-48','bb square-38','bn square-28','br square-18',
  'bp square-87','bp square-77','bp square-67','bp square-57','bp square-47','bp square-37','bp square-27','bp square-17',
  'wp square-82','wp square-72','wp square-62','wp square-52','wp square-42','wp square-32','wp square-22','wp square-12',
  'wr square-81','wn square-71','wb square-61','wk square-51','wq square-41','wb square-31','wn square-21','wr square-11'];
const toPieces = (list) => list.map((c) => { const [t, s] = c.split(' '); return { type: t, file: +s[7], rank: +s[8] }; });

test('placement from measured chess.com start pieces', () => {
  // chess.com rendered bk on square-58 (e8) and bq on 48 (d8) - standard start.
  assert.equal(placementFromPieces(toPieces(START_CLASSES)), START_PLACEMENT);
});

test('placement rejects doubled squares and missing kings', () => {
  assert.equal(placementFromPieces([{ type: 'wk', file: 5, rank: 1 }, { type: 'wq', file: 5, rank: 1 }]), null);
  assert.equal(placementFromPieces([{ type: 'wk', file: 5, rank: 1 }]), null);
});

test('replay of measured move list e4 c5 Nf3 d6', () => {
  const r = replay(['e4 ', 'c5 ', 'Nf3 ', 'd6 ']);
  assert.equal(r.fen, 'rnbqkbnr/pp2pppp/3p4/2p5/4P3/5N2/PPPP1PPP/RNBQKB1R w KQkq - 0 3');
});

test('normalizeSan handles figurines, annotations, zero castling', () => {
  assert.equal(normalizeSan('♘f3!?'), 'Nf3');
  assert.equal(normalizeSan('0-0'), 'O-O');
  assert.equal(normalizeSan('e8=Q+ '), 'e8=Q+');
});

test('resolvePosition: moves path, start path, highlight fallback', () => {
  const moves = resolvePosition({ pieces: toPieces(START_CLASSES), sans: [], highlights: [], bottomColor: 'w' });
  assert.equal(moves.source, 'start');
  // After 1.e4: pawn on e4 (square-54), highlight e2/e4, no move list -> black to move.
  const p = toPieces(START_CLASSES).map((x) => (x.type === 'wp' && x.file === 5 ? { ...x, rank: 4 } : x));
  const r = resolvePosition({ pieces: p, sans: [], highlights: [{ file: 5, rank: 2 }, { file: 5, rank: 4 }], bottomColor: 'w' });
  assert.equal(r.source, 'board');
  assert.equal(r.fen.split(' ')[1], 'b');
  assert.equal(r.sideKnown, true);
  // Move list that disagrees with the board is rejected.
  const bad = resolvePosition({ pieces: p, sans: ['d4'], highlights: [], bottomColor: 'w' });
  assert.equal(bad.source, 'board');
});

test('resolvePosition: no pieces readable (iPhone live game) falls back to the move list', () => {
  const base = { pieces: [], highlights: [], bottomColor: 'w', hasMoveList: true };
  const p = resolvePosition({ ...base, sans: ['e4', 'e5'] });
  assert.equal(p.source, 'moves-only');
  assert.equal(p.fen.split(' ').slice(0, 2).join(' '), 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w');
  assert.equal(p.plies, 2);
  assert.equal(resolvePosition({ ...base, sans: [] }).source, 'start-list');
  assert.equal(resolvePosition({ ...base, sans: ['e4', 'Ke7??x'] }).error, 'moves-unreadable');
  assert.equal(resolvePosition({ ...base, hasMoveList: false, sans: [] }).error, 'board-unreadable');
});

test('repertoire: every line legal, ids unique, several openings combine', async () => {
  const { REPERTOIRE } = await import('../src/config/repertoire.js');
  const { buildBook } = await import('../src/core/book.js');
  const { repertoireMoves, pickWeighted } = await import('../src/core/repertoire.js');
  for (const rep of REPERTOIRE) {
    assert.ok(rep.side === 'w' || rep.side === 'b', rep.id);
    assert.doesNotThrow(() => buildBook(rep.lines.map((san) => ({ san, w: 1 }))), rep.id);
  }
  assert.equal(new Set(REPERTOIRE.map((r) => r.id)).size, REPERTOIRE.length);
  // Two white openings from the start: both first moves offered, random pick covers both.
  const start = `${START_PLACEMENT} w KQkq - 0 1`;
  const both = repertoireMoves(start, ['italian', 'london']);
  assert.deepEqual(both.map((m) => m.san).sort(), ['d4', 'e4']);
  assert.equal(pickWeighted(both, () => 0).san, both[0].san);
  assert.equal(pickWeighted(both, () => 0.999).san, both[1].san);
  // Nothing chosen: nothing offered.
  assert.deepEqual(repertoireMoves(start, []), []);
});

test('orientation from the running clock', async () => {
  const { bottomColourByClock } = await import('../src/core/orient.js');
  const afterE4 = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  // Black to move and the bottom clock runs: black is at the bottom.
  assert.equal(bottomColourByClock({ fen: afterE4, top: 600, bottom: 595 }, { fen: afterE4, top: 600, bottom: 594 }), 'b');
  // Black to move and the top clock runs: white is at the bottom.
  assert.equal(bottomColourByClock({ fen: afterE4, top: 595, bottom: 600 }, { fen: afterE4, top: 594, bottom: 600 }), 'w');
  // Position changed between the readings, both or neither clock moved, unread clock: no verdict.
  assert.equal(bottomColourByClock({ fen: `${START_PLACEMENT} w KQkq - 0 1`, top: 600, bottom: 600 }, { fen: afterE4, top: 600, bottom: 599 }), null);
  assert.equal(bottomColourByClock({ fen: afterE4, top: 600, bottom: 600 }, { fen: afterE4, top: 599, bottom: 599 }), null);
  assert.equal(bottomColourByClock({ fen: afterE4, top: 600, bottom: 600 }, { fen: afterE4, top: 600, bottom: 600 }), null);
  assert.equal(bottomColourByClock({ fen: afterE4, top: null, bottom: 600 }, { fen: afterE4, top: null, bottom: 599 }), null);
});

test('fenFromPlacement: the side in check is the one to move', () => {
  assert.equal(fenFromPlacement('8/8/8/3k4/8/8/8/3QK3', 'w'), '8/8/8/3k4/8/8/8/3QK3 b - - 0 1');
  assert.equal(fenFromPlacement('8/8/8/3k4/8/8/8/3QK3', 'b'), '8/8/8/3k4/8/8/8/3QK3 b - - 0 1');
  assert.equal(fenFromPlacement('4r3/8/8/3k4/8/8/8/3QK3', 'w'), null); // both kings attacked: impossible
});

test('fenFromPlacement castling rights from home squares', () => {
  assert.equal(fenFromPlacement(START_PLACEMENT, 'w'), `${START_PLACEMENT} w KQkq - 0 1`);
});

test('parseClock formats', () => {
  assert.equal(parseClock('9:31'), 571);
  assert.equal(parseClock('0:09.8'), 9.8);
  assert.equal(parseClock('1:02:15'), 3735);
  assert.equal(parseClock('12.3'), 12.3);
  assert.equal(parseClock('Guest'), null);
  assert.equal(parseClock('9:61'), null);
  assert.equal(detectIncrement(55.2, 57.1), 2);
  assert.equal(detectIncrement(55, 54), null);
  assert.equal(startingClock(null, 1, 178, 180), 180);
  assert.equal(startingClock(180, 2, 175, 171), 180);    // the clocks run down during the first moves
  assert.equal(startingClock(600, 0, 180, 180), 180);    // the lobby showed another time control
  assert.equal(startingClock(600, 1, 180, 179), 180);
  assert.equal(startingClock(600, null, 200, 90), 600);  // no move list: may be the middle of the game
});

test('UCI info parsing and scores', () => {
  const l = parseInfo('info depth 10 seldepth 12 multipv 1 score cp 31 nodes 9492 nps 263666 hashfull 2 time 36 pv e2e4 c7c5 g1f3');
  assert.deepEqual([l.depth, l.multipv, l.cp, l.nodes, l.pv.length], [10, 1, 31, 9492, 3]);
  assert.equal(parseInfo('info depth 10 score cp 31 lowerbound pv e2e4'), null);
  assert.equal(parseInfo('info string NNUE evaluation'), null);
  const m = parseInfo('info depth 5 multipv 2 score mate -3 nodes 1 pv e2e4');
  assert.ok(scoreValue(m) < -90000);
  assert.deepEqual(parseBestmove('bestmove e2e4 ponder c7c5'), { move: 'e2e4', ponder: 'c7c5' });
  assert.deepEqual(parseBestmove('bestmove (none)'), { move: null, ponder: null });
  const c = collectLines([{ multipv: 1, depth: 3 }, { multipv: 2, depth: 3 }, { multipv: 1, depth: 4 }]);
  assert.equal(c[0].depth, 4);
  assert.deepEqual(whitePov({ cp: 50, mate: null }, 'b'), { cp: -50 });
  assert.equal(evalBarFraction({ cp: 0 }), 0.5);
  assert.equal(formatEval({ mate: -2 }), '-M2');
  assert.equal(formatEval({ cp: 134 }), '+1.3');
});

test('time pressure curve', () => {
  const P = DEFAULT_PRESSURE;
  assert.equal(pressureOf(300, P), 0);
  assert.equal(pressureOf(null, P), 0);
  assert.equal(pressureOf(60, P), 0.5);
  assert.equal(pressureOf(0, P), 1);
  const calm = effectiveElo(1500, 0, 300, P);
  const half = effectiveElo(1500, 0, 60, P);
  const zero = effectiveElo(1500, 0, 0, P);
  assert.equal(calm.engineElo, 1500);
  assert.ok(half.engineElo < 1500 && half.engineElo > zero.engineElo);
  assert.equal(zero.engineElo, 1500 - P.maxEloDrop);
  // faster under pressure
  const tCalm = thinkTimeMs(300, 0, 0, P);
  const tLow = thinkTimeMs(30, 0, pressureOf(30, P), P);
  assert.ok(tLow < tCalm, `${tLow} < ${tCalm}`);
  assert.ok(tLow >= P.minThinkMs);
  assert.ok(thinkTimeMs(2, 0, pressureOf(2, P), P) >= P.minThinkMs);
});

test('search plan modes and pools', () => {
  assert.equal(searchPlan(2000, 1000).mode, 'native');
  assert.equal(searchPlan(3300, 1000).mode, 'full');
  const low = searchPlan(800, 1000);
  assert.equal(low.mode, 'low');
  assert.ok(low.level > 0 && low.level < 1);
  assert.equal(lowLevelForElo(100), 0);
  assert.equal(poolOf(60), 'bullet');
  assert.equal(poolOf(300), 'blitz');
  assert.equal(poolOf(600), 'rapid');
});

test('low model prefers small loss, blunders at configured rate', () => {
  const lines = [{ cp: 50, mate: null, pv: ['a'] }, { cp: 40, mate: null, pv: ['b'] }, { cp: -400, mate: null, pv: ['c'] }];
  let seed = 1;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const n = { a: 0, b: 0, c: 0 };
  for (let i = 0; i < 20000; i++) n[pickLowModel(lines, { temperatureCp: 60, blunderChance: 0.05 }, rng).pv[0]]++;
  assert.ok(n.a > n.b && n.b > n.c);
  assert.ok(n.c / 20000 > 0.01 && n.c / 20000 < 0.04, `blunder share ${n.c / 20000}`);
});

test('arrow geometry: orientation and knight L-shape', async () => {
  const { squareCenter, arrowPoints } = await import('../src/ui/arrows.js');
  assert.deepEqual(squareCenter('a1', false), { x: 0.5, y: 7.5 });
  assert.deepEqual(squareCenter('a1', true), { x: 7.5, y: 0.5 });
  assert.deepEqual(squareCenter('h8', false), { x: 7.5, y: 0.5 });
  const g1 = squareCenter('g1', false), f3 = squareCenter('f3', false);
  const knight = arrowPoints(g1, f3);
  assert.equal(knight.length, 3);
  assert.deepEqual(knight[1], { x: g1.x, y: f3.y }); // long (vertical) leg first
  const b1 = squareCenter('b1', false), d2 = squareCenter('d2', false);
  assert.deepEqual(arrowPoints(b1, d2)[1], { x: d2.x, y: b1.y }); // long (horizontal) leg first
  assert.equal(arrowPoints(squareCenter('e2', false), squareCenter('e4', false)).length, 2);
});

test('opening book: every line legal, transpositions merge, Elo shapes depth and variety', async () => {
  const { buildBook, bookMoves, bookDepth, pickBook } = await import('../src/core/book.js');
  const book = buildBook(); // throws on any illegal line
  assert.ok(book.size > 300);
  const start = bookMoves(`${START_PLACEMENT} w KQkq - 0 1`);
  assert.equal(start[0].san, 'e4');
  // 1.d4 Nf6 2.c4 e6 3.Nc3 reached by two lines: one entry, weights summed.
  const nimzo = bookMoves('rnbqkb1r/pppp1ppp/4pn2/8/2PP4/2N5/PP2PPPP/R1BQKBNR b KQkq - 1 3');
  assert.equal(nimzo.filter((m) => m.san === 'Bb4').length, 1);
  assert.ok(bookDepth(500, 12) < bookDepth(2000, 12));
  assert.equal(bookDepth(2400, 8), 8); // user cap wins
  let seed = 7;
  const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const share = (elo) => { let e4 = 0; for (let i = 0; i < 4000; i++) if (pickBook(start, elo, rng).san === 'e4') e4++; return e4 / 4000; };
  assert.ok(share(2400) > share(500), 'strong players stick to the main move more');
});

test('complexity and think time', async () => {
  const { complexityOf } = await import('../src/core/position.js');
  const quiet = complexityOf(`${START_PLACEMENT} w KQkq - 0 1`);
  const sharp = complexityOf('r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 0 1');
  assert.ok(quiet >= 0 && quiet <= 1 && sharp >= 0 && sharp <= 1);
  assert.equal(complexityOf('k7/8/8/8/8/8/1r6/K7 w - - 0 1'), null); // Kxb2 is the only legal move
  const P = DEFAULT_PRESSURE;
  assert.ok(thinkTimeMs(300, 0, 0, P, 1) > thinkTimeMs(300, 0, 0, P, 0));
  assert.equal(thinkTimeMs(300, 0, 0, P, null), 120);
});

test('uciToSan', () => {
  assert.deepEqual(uciToSan(`${START_PLACEMENT} w KQkq - 0 1`, ['e2e4', 'c7c5', 'g1f3']), ['e4', 'c5', 'Nf3']);
});

test('replay cache: extends, takes back, survives a bad move', () => {
  assert.equal(replay(['e4', 'e5']).history.length, 2);
  const longer = replay(['e4', 'e5', 'Nf3']);
  assert.deepEqual(longer.history, ['e2e4', 'e7e5', 'g1f3']);
  assert.equal(replay(['e4', 'e5', 'Nf3', 'Zz9']), null);
  assert.deepEqual(replay(['e4', 'e5', 'Nf3']), longer);
  assert.deepEqual(replay(['e4']).history, ['e2e4']);
  assert.deepEqual(replay(['d4', 'd5']).history, ['d2d4', 'd7d5']);
});

test('same game: takeback yes, rematch no; stored facts only for the same game', async () => {
  const { isSameGame } = await import('../src/core/position.js');
  const { restoreGame } = await import('../src/core/session.js');
  const game = replay(['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Bc5']).history;
  assert.equal(isSameGame(game, game.slice(0, 4)), true);
  assert.equal(isSameGame(game.slice(0, 4), game), true);
  assert.equal(isSameGame(game, []), false);
  assert.equal(isSameGame(game, game.slice(0, 1)), false);
  assert.equal(isSameGame(game, ['d2d4']), false);
  const raw = JSON.stringify({ path: '/game/1', history: game, baseSec: 180, inc: 2, bottomByClock: 'b', side: 'x', pool: 'blitz' });
  assert.deepEqual(restoreGame(raw, '/game/1', game), { baseSec: 180, inc: 2, bottomByClock: 'b', side: null, pool: 'blitz', gameId: null });
  assert.equal(restoreGame(raw, '/game/2', game), null);
  assert.equal(restoreGame(raw, '/game/1', game.slice(0, 2)), null); // fewer moves: a rematch, not this game
  assert.equal(restoreGame('broken', '/game/1', game), null);
});

test('engine driver: silent engine rejects, then the next search still works', async (t) => {
  const { Engine } = await import('../src/engine/engine.js');
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const sent = [];
  let mute = true;
  const tr = { onLine: null, send(c) {
    sent.push(c);
    if (c === 'isready') queueMicrotask(() => tr.onLine('readyok'));
    if (c.startsWith('go') && !mute) queueMicrotask(() => tr.onLine('bestmove e2e4'));
  } };
  const e = new Engine(tr);
  const flush = async () => { for (let i = 0; i < 20; i++) await Promise.resolve(); };
  const stuck = assert.rejects(e.search('fen', { mode: 'full', multiPv: 1, movetime: 100 }), /engine silent/);
  await flush();
  t.mock.timers.tick(9000);
  await stuck;
  mute = false;
  const r = await e.search('fen', { mode: 'full', multiPv: 1, movetime: 100, searchMoves: ['e2e4'] }, null, ['d2d4']);
  assert.equal(r.bestmove, 'e2e4');
  assert.ok(sent.includes('position startpos moves d2d4'));
  assert.equal(sent.at(-1), 'go movetime 100 searchmoves e2e4');
});

test('review: marks, accuracy, missing evaluations, finished game', async () => {
  const { reviewGame, winChance, moveAccuracy, terminalEval } = await import('../src/core/review.js');
  assert.equal(winChance({ cp: 0 }), 50);
  assert.ok(winChance({ mate: 3 }) > 95 && winChance({ mate: -3 }) < 5);
  assert.ok(moveAccuracy(0) > 99.9 && moveAccuracy(100) < 1);
  // White keeps the balance, Black throws the game away, White gives part of it back.
  const r = reviewGame(['e4', 'f6', 'd4'], [{ cp: 20 }, { cp: 20 }, { cp: 400 }, { cp: 200 }]);
  assert.deepEqual(r.moves.map((m) => m.mark), [null, '??', '?']);
  assert.deepEqual([r.counts.b['??'], r.counts.w['?'], r.pending], [1, 1, 0]);
  assert.ok(r.accuracy.w > r.accuracy.b);
  // A move next to an unknown evaluation is not judged.
  const gap = reviewGame(['e4', 'f6', 'd4'], [{ cp: 20 }, undefined, { cp: 400 }, { cp: 400 }]);
  assert.deepEqual([gap.moves.map((m) => m.ply), gap.pending], [[3], 1]);
  assert.deepEqual(terminalEval('rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3'), { mate: -1 });
  assert.deepEqual(terminalEval('7k/5Q2/6K1/8/8/8/8/8 b - - 0 1'), { cp: 0 });
  assert.equal(terminalEval(`${START_PLACEMENT} w KQkq - 0 1`), null);
});

test('replay keeps clean SAN and every position', () => {
  const r = replay(['e4', '♞f6?!']);
  assert.deepEqual(r.played, ['e4', 'Nf6']);
  assert.equal(r.fens.length, 3);
  assert.equal(r.fens[0], `${START_PLACEMENT} w KQkq - 0 1`);
  assert.equal(r.fens[2], r.fen);
});

test('spoken moves', async () => {
  const { spokenMove } = await import('../src/core/speech.js');
  assert.equal(spokenMove('Nxf7+'), 'knight takes F 7, check');
  assert.equal(spokenMove('e4'), 'E 4');
  assert.equal(spokenMove('exd5'), 'pawn E takes D 5');
  assert.equal(spokenMove('Rad1'), 'rook A to D 1');
  assert.equal(spokenMove('O-O-O#'), 'castle queenside, checkmate');
  assert.equal(spokenMove('e8=Q'), 'E 8, promote to queen');
});

test('games journal: updates one entry per game, skips short and unfinished reviews', async () => {
  const { recordGame, parseGames, averageAccuracy } = await import('../src/core/games.js');
  const rv = (n, w, pending = 0) => ({ moves: Array(n).fill({}), pending, accuracy: { w, b: 50 } });
  let g = recordGame([], 100, 'w', rv(12, 80));
  g = recordGame(g, 100, 'w', rv(14, 90));
  g = recordGame(g, 200, 'b', rv(20, 70));
  assert.deepEqual(g.map((x) => [x.id, x.own, x.plies]), [[200, 50, 20], [100, 90, 14]]);
  assert.equal(averageAccuracy(g), 70);
  assert.equal(recordGame(g, 300, 'w', rv(4, 99)), g);
  assert.equal(recordGame(g, 300, 'w', rv(40, 99, 2)), g);
  assert.deepEqual(parseGames(JSON.stringify(g)), g);
  assert.deepEqual(parseGames('[{"id":"x"}, null]'), []);
});

test('opening preview: every opening has a position and starts with its own first move', () => {
  for (const r of REPERTOIRE) {
    const o = openingPreview(r.id);
    assert.ok(o.text.startsWith(`1.\u00A0${r.lines[0].split(' ')[0]}`) && o.fen && o.last && o.side === r.side, r.id);
  }
  assert.match(openingPreview('italian').text, /^1.\u00A0e4 e5 2.\u00A0Nf3 Nc6 3.\u00A0Bc4/);
});

test('the page finds the app around it: iOS, Windows or none', () => {
  const sent = [];
  try {
    globalThis.window = {};
    assert.equal(platform(), 'web');
    assert.equal(nativeHandler('wcEngine'), null);
    window.chrome = { webview: { postMessage: (m) => sent.push(m) } };
    assert.equal(platform(), 'windows');
    nativeHandler('wcEngine').postMessage('uci');
    assert.deepEqual(sent, [{ to: 'wcEngine', body: 'uci' }]);
    const wcNative = { postMessage() {} };
    window.webkit = { messageHandlers: { wcNative } };
    assert.equal(platform(), 'ios');
    assert.equal(nativeHandler('wcNative'), wcNative);
  } finally { delete globalThis.window; }
});
