import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawnEngine } from '../tools/node-engine.mjs';
import { analyze } from '../src/core/analyze.js';
import { DEFAULT_PRESSURE } from '../src/config/strength.js';

const engine = spawnEngine();
after(() => engine.kill());
const START = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const base = { userColor: 'w', scaleOffset: 0, incSec: 0, pressure: DEFAULT_PRESSURE, predict: true };

test('engine init', async () => { await engine.init(); });

test('native mode reports the chosen line (MultiPV 4) and a 3-ply prediction', async () => {
  const r = await analyze(engine, { ...base, fen: START, elo: 1600, clockSec: 600 });
  assert.equal(r.kind, 'own');
  assert.equal(r.plan.mode, 'native');
  assert.ok(r.move && r.reply && r.answer, JSON.stringify(r.san));
  assert.ok(r.depth > 0);
});

test('low mode below 1320', async () => {
  const r = await analyze(engine, { ...base, fen: START, elo: 700, clockSec: 600 });
  assert.equal(r.plan.mode, 'low');
  assert.ok(r.move && r.reply && r.answer, JSON.stringify(r.san));
});

test('opponent turn gives expected move and premove', async () => {
  const fen = 'rnbqkbnr/pppppppp/8/8/4P3/8/PPPP1PPP/RNBQKBNR b KQkq - 0 1';
  const r = await analyze(engine, { ...base, fen, elo: 1600, clockSec: 600 });
  assert.equal(r.kind, 'opponent');
  assert.ok(r.move && r.reply && !r.answer);
});

test('time pressure lowers effective Elo and think time', async () => {
  const calm = await analyze(engine, { ...base, fen: START, elo: 1600, clockSec: 300 });
  const hurry = await analyze(engine, { ...base, fen: START, elo: 1600, clockSec: 20 });
  assert.ok(hurry.eff.engineElo < calm.eff.engineElo);
  assert.ok(hurry.think < calm.think);
});

test('superseded search returns null', async () => {
  const p1 = analyze(engine, { ...base, fen: START, elo: 2500, clockSec: null });
  const p2 = analyze(engine, { ...base, fen: START, elo: 2500, clockSec: 300 });
  assert.equal(await p1, null);
  assert.ok(await p2);
});

test('opening book answers early moves and keeps eval and prediction', async () => {
  const r = await analyze(engine, { ...base, fen: START, elo: 1600, clockSec: 600, plies: 0, book: { enabled: true, maxPlies: 12 } });
  assert.equal(r.fromBook, true);
  assert.equal(r.plan.mode, 'book');
  assert.ok(['e2e4', 'd2d4', 'c2c4', 'g1f3'].includes(r.move), r.move);
  assert.ok(r.reply && r.answer && r.eval, JSON.stringify(r.san));
  // Past the depth limit the engine takes over.
  const late = await analyze(engine, { ...base, fen: START, elo: 1600, clockSec: 600, plies: 40, book: { enabled: true, maxPlies: 12 } });
  assert.equal(late.fromBook, false);
});

test('chosen opening (Alien Gambit) leads the hint and the prediction, then the engine takes over', async () => {
  const { Chess } = await import('chess.js');
  const at = (san) => { const g = new Chess(); for (const m of san.split(' ')) g.move(m); return g.fen(); };
  const ctx = { ...base, userColor: 'w', elo: 1600, clockSec: 600, book: { enabled: true, maxPlies: 12 }, repertoire: ['alien'] };
  // Our move after 4...Nf6: Ng5; Black is expected to play h6, then the premove Nxf7.
  const r = await analyze(engine, { ...ctx, fen: at('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6'), plies: 8 });
  assert.equal(r.plan.mode, 'repertoire');
  assert.equal(r.repertoire, 'Alien Gambit');
  assert.deepEqual([r.san.move, r.san.reply, r.san.answer], ['Ng5', 'h6', 'Nxf7']);
  // Opponent to move inside the line: their predicted move comes from the line.
  const o = await analyze(engine, { ...ctx, fen: at('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5'), plies: 9 });
  assert.equal(o.kind, 'opponent');
  assert.deepEqual([o.san.move, o.san.reply], ['h6', 'Nxf7']);
  // Black leaves the line (5...e6 instead of h6): no opening move, normal analysis.
  const off = await analyze(engine, { ...ctx, fen: at('e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 e6'), plies: 10, book: { enabled: false, maxPlies: 12 } });
  assert.equal(off.repertoire, null);
  assert.notEqual(off.plan.mode, 'repertoire');
});

test('mate position: no legal moves', async () => {
  const mated = 'rnb1kbnr/pppp1ppp/8/4p3/6Pq/5P2/PPPPP2P/RNBQKBNR w KQkq - 1 3';
  const r = await analyze(engine, { ...base, fen: mated, elo: 1600, clockSec: 300 });
  assert.equal(r.terminal, true);
});
