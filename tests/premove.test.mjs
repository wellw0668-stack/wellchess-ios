import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { spawnEngine } from '../tools/node-engine.mjs';
import { analyze, checkPremove, prepare } from '../src/core/analyze.js';
import { bookKey } from '../src/core/book.js';
import { DEFAULT_PRESSURE } from '../src/config/strength.js';

const engine = spawnEngine();
after(() => engine.kill());
const base = { userColor: 'w', scaleOffset: 0, incSec: 0, pressure: DEFAULT_PRESSURE, predict: true, clockSec: 300 };
const at = (san) => { const g = new Chess(); const history = san.split(' ').map((m) => g.move(m).lan); return { fen: g.fen(), history, plies: history.length }; };

test('engine init', async () => { await engine.init(); });

test('premove shown on the opponent turn becomes the hint when they play the predicted move', async () => {
  const promises = new Map();
  const start = at('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O');
  const r = await analyze(engine, { ...base, ...start, elo: 800, promises });
  assert.ok(r.reply && r.premove, JSON.stringify(r.san));
  const g = new Chess(start.fen);
  g.move({ from: r.move.slice(0, 2), to: r.move.slice(2, 4), promotion: r.move[4] });
  assert.equal(promises.get(bookKey(g.fen())).uci, r.reply);
  const next = await analyze(engine, { ...base, fen: g.fen(), history: [...start.history, r.move], plies: start.plies + 1, elo: 800, promises });
  assert.equal(next.move, r.reply);
  assert.ok(next.eval);
});

test('instant arrows: answers prepared on the opponent turn are shown without a search', async () => {
  const promises = new Map(), ctx = { ...base, ...at('e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O'), elo: 1800, promises, instant: true };
  const r = await analyze(engine, ctx);
  assert.ok(r.think <= 150);
  assert.ok(await prepare(engine, ctx) >= 6);
  const g = new Chess(ctx.fen);
  // Another reply than the predicted one.
  const other = g.moves({ verbose: true }).find((m) => m.lan !== r.move && promises.has(bookKey(m.after)));
  g.move(other.san);
  const known = promises.get(bookKey(g.fen()));
  let first = null;
  const searches = engine.gen;
  const next = await analyze(engine, { ...ctx, fen: g.fen(), history: [...ctx.history, other.lan], plies: ctx.plies + 1 }, (p) => { first = first || { move: p.move, searches: engine.gen }; });
  assert.deepEqual(first, { move: known.uci, searches });
  assert.equal(next.move, known.uci);
  assert.ok(next.reply && next.answer && next.alts.length && next.think <= 100);
});

test('the hint arrives before the prediction', async () => {
  const seen = [];
  const r = await analyze(engine, { ...base, ...at('e4 e5 Nf3 Nc6'), elo: 1600, promises: new Map() }, (p) => seen.push([p.move, p.reply]));
  assert.equal(seen[0][0], r.move);
  assert.equal(seen[0][1], null);
});

test('premove check: hanging the queen against another reply is risky', async () => {
  // Black to move. Premove Qxd5 always drops the queen to the e6 pawn or the f6 knight; Ke2 is harmless.
  const fen = '4k3/8/4pn2/3p4/8/8/8/3QK3 b - - 0 1';
  const line = (uci) => ({ pv: [uci], cp: -500, mate: null });
  const bad = await checkPremove(engine, fen, 'f6e4', 'd1d5', [line('f6e4'), line('e8e7')], null);
  assert.equal(bad.safe, false);
  assert.equal(bad.against, 'Ke7');
  const quiet = await checkPremove(engine, fen, 'f6e4', 'e1e2', [line('f6e4'), line('e8e7')], null);
  assert.equal(quiet.safe, true);
  assert.equal(quiet.checked, 1);
});

test('the engine sees repetition through the move history', async () => {
  // ...Ng8 repeats the start position for the third time: a draw, visible only with the history.
  const shuffle = ['g1f3', 'g8f6', 'f3g1', 'f6g8', 'g1f3', 'g8f6', 'f3g1'];
  const g = new Chess();
  for (const u of shuffle) g.move({ from: u.slice(0, 2), to: u.slice(2, 4) });
  const plan = { mode: 'full', multiPv: 1, movetime: 200, searchMoves: ['f6g8'] };
  const withHistory = await engine.search(g.fen(), plan, null, shuffle);
  assert.equal(withHistory.lines[0].cp, 0);
});

test('threat: mate on f7 is reported, a quiet position has none, no answer while in check', async () => {
  const { findThreat, passMove } = await import('../src/core/threat.js');
  const mate = at('e4 e5 Bc4 Nc6 Qh5').fen; // Black to move, White threatens Qxf7#
  const t = await findThreat(engine, mate, { cp: 30 });
  assert.equal(t.san, 'Qxf7#');
  assert.equal(await findThreat(engine, at('e4 e5').fen, { cp: 30 }), null);
  assert.equal(passMove(at('e4 e5 Qh5 Nc6 Qxf7').fen), null);
});
