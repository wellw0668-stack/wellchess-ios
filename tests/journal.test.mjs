import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { insights, phaseOf } from '../src/core/insights.js';
import { paceOf } from '../src/core/pace.js';
import { averageAccuracy } from '../src/core/games.js';
import { eachGame, makeGame, packGame, unpackGame } from '../src/core/moments.js';
import { makeBackup, mergeGames, readBackup } from '../src/core/backup.js';
import { DEFAULTS, sanitize } from '../src/settings.js';

test('time per move from the clocks', () => {
  // 3+2: the user plays White; 10 s and 4 s spent, the opponent 7 s.
  const p = paceOf([
    { ply: 0, bottom: 180, top: 180, mine: true }, { ply: 1, bottom: 172, top: 180, mine: false },
    { ply: 2, bottom: 172, top: 175, mine: true }, { ply: 3, bottom: 170, top: 175, mine: false },
    { ply: 6, bottom: 150, top: 160, mine: true }], 2);
  assert.deepEqual(p, { own: 7, opp: 7, last: 4 });
  assert.deepEqual(paceOf([], 0), { own: null, opp: null, last: null });
});

test('phases and patterns over the journal', () => {
  assert.equal(phaseOf(new Chess().fen(), 1), 'opening');
  assert.equal(phaseOf(new Chess().fen(), 30), 'middle');
  assert.equal(phaseOf('4k3/8/8/8/8/8/4R3/4K3 w - - 0 1', 90), 'end');
  const g = new Chess(), fens = [g.fen()], history = [], played = ['f3', 'e5', 'g4', 'Qh4#'];
  for (const san of played) { const m = g.move(san); history.push(m.lan); fens.push(m.after); }
  // Before 2.g4?? the engine wants 2.g3, which stops the mate on h4 only by board facts, so the theme comes from the reasons or stays empty.
  const game = makeGame({ id: 5, side: 'w', played, history, fens }, [{ cp: 30, best: 'e2e4' }, { cp: -60, best: 'e7e5' }, { cp: -50, best: 'b1c3' }, { mate: -1, best: 'd8h4' }, { mate: -1 }]);
  const entry = (id, own, extra = {}) => ({ id, side: 'w', own, opp: 90, plies: 4, ...packGame(game), ...extra });
  const d = insights([entry(3, 60), entry(2, 40, { spar: 900 }), { id: 1, side: 'b', own: 50, opp: 50, plies: 40 }]);
  assert.equal(d.games, 2);
  assert.equal(d.mistakes, 2);
  assert.equal(d.phases.opening.mistakes, 2);
  assert.deepEqual(d.trend.map((t) => [t.own, t.spar]), [[50, false], [40, true], [60, false]]);
  assert.deepEqual(d.openings, [{ name: 'Barnes Opening', games: 2, accuracy: 50 }]);
  assert.deepEqual(d.sides, { w: { accuracy: 50, games: 2 }, b: { accuracy: null, games: 0 } });
  assert.equal(averageAccuracy([entry(3, 60), entry(2, 40, { spar: 900 })]), 60);
  assert.equal(averageAccuracy([entry(2, 40, { spar: 900 })]), null);
});

test('backup: round trip, foreign text and merging of games', () => {
  const games = [{ id: 7, side: 'w', own: 80, opp: 70, plies: 40, uci: 'e2e4', ev: '10 20' }];
  const text = makeBackup({ settings: { ...DEFAULTS, arrowColor: 'mint' }, games }, '2026-12-27T10:00:00.000Z');
  const b = readBackup(`\n${text} `);
  assert.deepEqual([b.date, b.games], ['2026-12-27', games]);
  assert.equal(sanitize(b.settings).arrowColor, 'mint');
  for (const bad of ['', 'hello', '{}', '{"app":"WellChess","format":99}', 'null']) assert.equal(readBackup(bad), null);
  const damaged = readBackup('{"app":"WellChess","format":1,"games":[{"id":"x"}],"progress":{"solved":3}}');
  assert.deepEqual([damaged.games, sanitize(damaged.settings)], [[], DEFAULTS]);
  const here = [{ ...games[0], own: 99 }];
  assert.deepEqual(mergeGames(here, [...games, { ...games[0], id: 9 }]).map((g) => [g.id, g.own]), [[9, 80], [7, 99]]);
});

test('journal is replayed step by step and only once', async () => {
  const entry = { id: 1, side: 'w', own: 80, opp: 70, plies: 2, uci: 'e2e4 e7e5', ev: '20,e2e4 25,e7e5 20,g1f3' };
  assert.equal(unpackGame(entry), unpackGame(entry));
  let steps = 0;
  assert.equal(await eachGame([entry, entry], () => { steps++; }), true);
  assert.equal(steps, 2);
  const slow = () => { const t = performance.now(); while (performance.now() - t < 3); };
  assert.equal(await eachGame([entry, entry], slow, () => false), false);
});
