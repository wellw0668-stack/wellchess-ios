import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { explore, habitAt, openingSteps, weakSpots } from '../src/core/explorer.js';
import { makeGame, packGame } from '../src/core/moments.js';

/** Journal entry; cps: White's evaluation before the first move and after each; best: {ply: engine's move there}. */
function entry(id, side, sans, cps, best = {}, extra = {}) {
  const g = new Chess(), fens = [g.fen()], history = [], played = [];
  for (const san of sans.split(' ')) { const m = g.move(san); played.push(m.san); history.push(m.lan); fens.push(m.after); }
  const game = makeGame({ id, side, played, history, fens }, cps.map((cp, i) => ({ cp, ...(best[i] ? { best: best[i] } : {}) })));
  return { id, side, own: 80, opp: 80, plies: played.length, ...packGame(game), ...extra };
}
const START = new Chess().fen();
const fenOf = (sans) => { const g = new Chess(); for (const s of sans.split(' ')) g.move(s); return g.fen(); };

test('moves played from a position, most played first, with the user\'s chances', () => {
  const games = [
    entry(4, 'w', 'e4 e5 Nf3', [20, 20, 20, 20], { 0: 'e2e4' }), entry(3, 'w', 'e4 c5 Nf3', [20, 20, 20, 20]), entry(2, 'w', 'd4 d5', [20, 0, 0]),
    entry(5, 'w', 'c4 e5', [20, 20, 20], {}, { spar: 1200 }), entry(1, 'b', 'e4 e5', [20, 200, 200]),
  ];
  const d = explore(games, 'w', START);
  assert.deepEqual([d.games, d.best, d.moves.map((m) => [m.san, m.games])], [3, 'e2e4', [['e4', 2], ['d4', 1]]]);
  assert.equal(Math.round(d.moves[1].chance), 50);
  const black = explore(games, 'b', START);
  assert.ok(black.moves[0].chance < 40, 'chances are the user\'s, not White\'s');
  assert.deepEqual(explore(games, 'w', fenOf('a4')), { games: 0, best: null, moves: [] });
});

test('transpositions lead to the same position', () => {
  const games = [entry(1, 'w', 'd4 d5 c4 e6', [0, 0, 0, 0, 0]), entry(2, 'w', 'c4 e6 d4 d5', [0, 0, 0, 0, 0]), entry(3, 'w', 'd4 d5 c4 e6 Nc3', [0, 0, 0, 0, 0, 0])];
  assert.equal(explore([...games, entry(4, 'w', 'c4 e6 d4 d5 Nc3', [0, 0, 0, 0, 0, 0])], 'w', fenOf('d4 d5 c4 e6')).games, 2); // the two games that went on
});

test('weak spots: repeated costly moves of the user only', () => {
  const bad = (id, extra) => entry(id, 'w', 'e4 e5 Nf3 Nc6 Nxe5 Nxe5', [20, 20, 20, 20, 20, -250, -250], { 4: 'f1b5' }, extra);
  const [spot, ...rest] = weakSpots([bad(9), bad(8), bad(7, { spar: 900 })]);
  assert.deepEqual(rest, []);
  assert.deepEqual([spot.san, spot.best, spot.games, spot.side, spot.path.length], ['Nxe5', 'f1b5', 2, 'w', 4]);
  assert.ok(spot.lost > 15);
  assert.equal(spot.fen, fenOf('e4 e5 Nf3 Nc6'));
  const here = fenOf('e4 e5 Nf3 Nc6');
  assert.equal(habitAt([bad(9), bad(8)], 'w', here).san, 'Nxe5');
  assert.equal(habitAt([bad(9), bad(8)], 'w', here, 9), null); // the game being played does not count
  assert.equal(habitAt([bad(9), bad(8)], 'w', START), null);
  assert.deepEqual(weakSpots([bad(9)]), []); // once is not a habit
  assert.deepEqual(openingSteps({ id: 1, side: 'w' }), []); // an entry from before 1.3 has no moves
});
