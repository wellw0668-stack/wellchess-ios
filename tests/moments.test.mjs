import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { costliest, topMoments, makeGame, packGame, unpackGame, positionView, viewArrows, viewMark, betterMove } from '../src/core/moments.js';
import { recordGame, parseGames } from '../src/core/games.js';

const sampleGame = () => {
  const g = new Chess();
  const played = ['f3', 'e5', 'g4', 'Qh4#'], fens = [g.fen()], history = [];
  for (const san of played) { const m = g.move(san); history.push(m.lan); fens.push(m.after); }
  const evals = [{ cp: 30, best: 'e2e4' }, { cp: -60, best: 'e7e5' }, { cp: -50, best: 'b1c3' }, { mate: -1, best: 'd8h4' }, { mate: -1 }];
  return makeGame({ id: 7, side: 'w', played, history, fens }, evals);
};

test('a game survives the journal', () => {
  const game = sampleGame();
  const entry = { id: 7, side: 'w', own: 40, opp: 100, plies: 4, opening: game.opening, ...packGame(game) };
  const back = unpackGame(parseGames(JSON.stringify([entry]))[0]);
  assert.deepEqual(back, game);
  assert.equal(unpackGame({ id: 1, side: 'w' }), null);
  assert.equal(unpackGame({ ...entry, uci: 'e2e5' }), null);
  assert.equal(unpackGame({ ...entry, ev: '1 2' }), null);
  const review = { moves: Array(12).fill({}), pending: 0, accuracy: { w: 90, b: 80 } };
  assert.equal(recordGame([], 1, 'w', review, () => ({ uci: 'e2e4' }))[0].uci, 'e2e4');
});

test('reviewed position: verdict, better move and arrows', () => {
  const game = sampleGame();
  const v = positionView(game, 3);
  assert.equal(v.move.mark, '??');
  assert.equal(v.better.san, 'Nc3');
  assert.equal(v.next.san, 'Qh4#');
  assert.deepEqual(viewArrows(v).map((a) => a.kind), ['move']);           // the best move was played next
  assert.deepEqual(viewArrows(positionView(game, 2)).map((a) => a.kind), ['move', 'played']);
  assert.deepEqual(viewMark(v), { sq: 'g4', text: '??' });
  assert.equal(viewMark(positionView(game, 0)), null);
  assert.equal(betterMove(game, 2), null);
});

test('the costliest mistake of one side and the most telling moments in game order', () => {
  const m = (ply, mark, drop) => ({ ply, side: ply % 2 ? 'w' : 'b', mark, drop });
  const moves = [m(1, '?!', 6), m(2, '??', 40), m(3, '?', 12), m(4, null, 0), m(5, '!!', 0), m(7, '??', 25), m(9, '?!', 5)];
  assert.equal(costliest(moves, 'w').ply, 7);
  assert.equal(costliest(moves, 'b').ply, 2);
  assert.equal(costliest([m(5, '!!', 0)], 'w'), null);
  const marked = moves.filter((x) => x.mark);
  assert.deepEqual(topMoments(marked, 3).map((x) => x.ply), [2, 5, 7]);
  assert.deepEqual(topMoments(marked, 99), marked);
});
