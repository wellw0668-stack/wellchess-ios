import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Chess } from 'chess.js';
import { explainMove, isSacrifice, pieceAt } from '../src/core/explain.js';
import { boardOf, exchange } from '../src/core/tactics.js';
import { openingName } from '../src/core/opening.js';
import { OPENING_NAMES } from '../src/config/openings.js';
import { REPERTOIRE } from '../src/config/repertoire.js';
import { reviewGame } from '../src/core/review.js';
import { buildPgn, resultOf } from '../src/core/pgn.js';
import { alternativeArrow, otherMoves, pathOf } from '../src/core/alternative.js';
import { arrowPoints, badgeSpot, squareCenter } from '../src/ui/arrows.js';
import { hintCard, miniText, stripText, viewCard } from '../src/ui/card.js';

const why = (fen, san, options) => explainMove(fen, new Chess(fen).move(san).lan, options);
const START = new Chess().fen();

test('explainMove names tactics that are really on the board', () => {
  assert.deepEqual(why('r3k3/8/8/3N4/8/8/8/4K3 w - - 0 30', 'Nc7+'), ['Forks king and rook', 'Check']);
  assert.deepEqual(why('r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', 'Qxf7#'), ['Checkmate']);
  assert.equal(why('r1bqkbnr/ppp2ppp/2np4/4p3/3PP3/5N2/PPP2PPP/RNBQKB1R w KQkq - 0 4', 'Bb5')[0], 'Pins the knight to the king');
  assert.equal(why('rnb1kbnr/pppp1ppp/8/4p3/4P2q/5N2/PPPP1PPP/RNBQKB1R w KQkq - 2 3', 'Nxh4')[0], 'Wins a queen');
  assert.equal(why('rnbqkbnr/pppp1ppp/8/4p3/4P3/5N2/PPPP1PPP/RNBQKB1R b KQkq - 1 2', 'Nc6')[0], 'Protects the pawn on e5');
  assert.deepEqual(why(START, 'Nf3'), ['Develops the knight']);
});

test('explainMove: a sacrifice is named only when it is sound or planned', () => {
  const alien = 'rnbqkb1r/pp2ppp1/2p2n1p/6N1/3P4/8/PPP2PPP/R1BQKBNR w KQkq - 0 6';
  assert.deepEqual(why(alien, 'Nxf7', { line: { cp: -120, mate: null } }), []);
  assert.equal(why(alien, 'Nxf7', { planned: true })[0], 'Sacrifices the knight for a pawn');
  assert.equal(isSacrifice(alien, 'g5f7'), true);
  assert.equal(isSacrifice(START, 'e2e4'), false);
});

test('explainMove: stopping a mate threat', () => {
  // Scholar's mate threat Qxf7#; ...Qe7 guards f7, ...a6 does not.
  const fen = 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR b KQkq - 3 3';
  const threat = { uci: 'h5f7', san: 'Qxf7#' };
  assert.equal(why(fen, 'Qe7', { threat })[0], 'Stops Qxf7#');
  assert.ok(!why(fen, 'a6', { threat }).includes('Stops Qxf7#'));
});

test('exchange counts recaptures and pinned defenders', () => {
  // Rook takes a pawn defended by a pawn: loses four.
  assert.equal(exchange(boardOf('4k3/2p5/3p4/8/8/8/3R4/3K4 w - - 0 1'), 'd6', 'w'), 0);
  assert.equal(exchange(boardOf('4k3/2p5/3p4/8/8/8/3R4/3K4 w - - 0 1'), 'd6', 'w', 'd2'), -4);
  // The knight on e7 is pinned to its king by the rook on e1, so it does not defend d5.
  assert.equal(exchange(boardOf('4k3/4n3/8/3p4/8/2N5/8/3KR3 w - - 0 1'), 'd5', 'w'), 1);
  assert.equal(pieceAt(START, 'g1'), 'knight');
});

test('opening names: every line is legal, the longest match wins', () => {
  for (const o of OPENING_NAMES) {
    const g = new Chess();
    for (const san of o.san) assert.equal(g.move(san).san, san, o.name);
  }
  assert.equal(openingName([]), null);
  assert.equal(openingName(['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'd3']), 'Ruy Lopez: Morphy Defense');
  assert.equal(openingName(['a3', 'h5']), "Anderssen's Opening");
  // Every opening the user can choose has a name of its own family.
  for (const r of REPERTOIRE) for (const line of r.lines) assert.ok(openingName(line.split(/\s+/)), r.name);
});

test('review grades moves and finds a brilliant sacrifice', () => {
  // Lasker - Thomas 1912, 11.Qxh7+!! from the position before it.
  const fens = ['rn3rk1/pbppq1pp/1p2pb2/4N2Q/3PN3/3B4/PPP2PPP/R3K2R w KQ - 6 11'];
  const g = new Chess(fens[0]); g.move('Qxh7+'); fens.push(g.fen()); g.move('Kxh7'); fens.push(g.fen());
  const r = reviewGame(['Qxh7+', 'Kxh7'], [{ cp: 300, best: 'h5h7' }, { cp: 320, best: 'g8h7' }, { cp: 330, best: 'e4f6' }], { fens, history: ['h5h7', 'g8h7'] });
  assert.deepEqual(r.moves.map((m) => [m.mark, m.grade]), [['!!', 'brilliant'], [null, 'best']]);
  assert.deepEqual(r.grades, { w: { brilliant: 1 }, b: { best: 1 } });
  // Without the engine's move nothing is called best or brilliant.
  assert.deepEqual(reviewGame(['Qxh7+'], [{ cp: 300 }, { cp: 320 }]).moves[0].grade, 'excellent');
});

test('PGN round-trips through chess.js with marks and evaluations', () => {
  const sans = ['f3', 'e5', 'g4', 'Qh4#'];
  const review = reviewGame(sans, [{ cp: 30 }, { cp: -60 }, { cp: -50 }, { mate: -1 }, { mate: -1 }]);
  const pgn = buildPgn(sans, review, { date: new Date(2026, 11, 27), side: 'b', opening: 'Barnes Opening', result: resultOf({ mate: -1 }) });
  const g = new Chess();
  g.loadPgn(pgn);
  assert.deepEqual(g.history(), sans);
  assert.match(pgn, /\[Result "0-1"\]/);
  assert.match(pgn, /\[Date "2026\.12\.27"\]/);
  assert.match(pgn, /g4 \$4/);
  assert.match(pgn, /\[%eval -0\.60\]/);
  assert.match(buildPgn(['e4', 'e5'], null), /1\. e4 e5 \*/);
  assert.equal(resultOf(null), '*');
});

test('hint card hides the move until it is revealed', () => {
  const r = { kind: 'own', turn: 'w', move: 'g1f3', san: { move: 'Nf3', reply: 'd5', answer: 'd4' }, eval: { cp: 30 }, alts: [{ san: 'e4', eval: { cp: 25 } }] };
  const coach = { reasons: ['Develops the knight'], piece: 'knight', from: 'g1' };
  const text = (level) => JSON.stringify([hintCard(r, { level, coach, side: 'w', showWhy: true }), miniText(r, { level, coach, predict: true, view: null })]);
  assert.ok(!/Nf3|knight|d5/.test(text(0)));
  assert.ok(/knight on g1/.test(text(1)) && !/Nf3|d5/.test(text(1)));
  assert.ok(/Nf3/.test(text(2)) && /Develops the knight/.test(text(2)) && /Also possible/.test(text(2)));
  const opp = { kind: 'opponent', turn: 'b', move: 'd7d5', san: { move: 'd5', reply: 'Nf3' }, eval: { cp: 0 } };
  assert.ok(!hintCard(opp, { level: 1, coach: null, side: 'w', showWhy: true }).body.includes('Nf3'));
  const v = viewCard({ ply: 1, ev: { cp: -60 }, move: { ply: 1, san: 'f3', mark: '?!', grade: 'inaccuracy', drop: 8 }, better: { san: 'e4', reasons: ['Takes space in the centre'] }, next: null }, 'w');
  assert.ok(v.san === '1. f3' && /Better was<b>e4/.test(v.body) && /−8%/.test(v.body));
});

test('hint card: warning about a habit and the summary after mate', () => {
  const r = { kind: 'own', turn: 'w', move: 'f1b5', san: { move: 'Bb5' }, eval: { cp: 30 } };
  const habit = { san: 'Nxe5', uci: 'f3e5', games: 3, lost: 14.6 };
  const body = (res, level) => hintCard(res, { level, coach: null, side: 'w', showWhy: true, habit }).body;
  assert.match(body(r, 2), /Not Nxe5 again: 15% lost on average in 3 games/);
  assert.match(body(r, 0), /Not Nxe5 again/);
  assert.doesNotMatch(body({ ...r, alts: [{ uci: 'f3e5', san: 'Nxe5', eval: { cp: 20 } }, { uci: 'd2d4', san: 'd4', eval: { cp: 10 } }] }, 2), /<b>Nxe5/);
  assert.doesNotMatch(body({ ...r, move: 'f3e5' }, 2), /again/); // the hint itself may be that move at a low rating
  const review = { points: [{ ev: { mate: -1 } }], accuracy: { w: 41.2, b: 100 }, counts: { w: { '?!': 0, '?': 1, '??': 1 }, b: {} }, pending: 0 };
  const over = (rv, side) => hintCard({ terminal: true }, { level: 2, coach: null, side, showWhy: true, game: { review: rv } });
  assert.equal(over(review, 'w').san, 'You lost');
  assert.equal(over(review, 'w').pill, '#');
  assert.equal(over(review, 'b').san, 'You won');
  assert.match(over(review, 'w').body, /41\.2%.*<b>2<\/b>.*Open the review/);
  assert.match(over({ ...review, pending: 3 }, 'w').body, /left: 3/);
  assert.equal(over({ ...review, points: [{ ev: { cp: 0 } }] }, 'w').san, 'Draw');
});

test('alternative arrow: only a second move close to the hint, for either side', () => {
  const cp = (v) => ({ cp: v, mate: null }), mate = (v) => ({ cp: null, mate: v });
  const own = (turn, moveEval, alt, move = 'e2e4') => ({ turn, move, moveEval, eval: moveEval, alts: [{ uci: 'd2d4', san: 'd4', eval: alt }, { uci: 'g1f3', san: 'Nf3', eval: alt }] });
  assert.equal(alternativeArrow(own('w', cp(40), cp(20)), null), 'd2d4');
  assert.equal(alternativeArrow(own('w', cp(40), cp(-300)), null), null);
  assert.equal(alternativeArrow(own('b', cp(-40), cp(-20)), null), 'd2d4');
  assert.equal(alternativeArrow(own('b', cp(-40), cp(300)), null), null);
  assert.equal(alternativeArrow(own('w', cp(-300), cp(40)), null), 'd2d4'); // a weak level may pick a worse move than the alternative
  assert.equal(alternativeArrow(own('w', mate(2), cp(500)), null), null);
  assert.equal(alternativeArrow(own('b', mate(-2), mate(-3)), null), 'd2d4');
  const warned = own('w', cp(40), cp(20));
  assert.equal(alternativeArrow(warned, { uci: 'd2d4' }), 'g1f3');
  assert.deepEqual(otherMoves(warned, { uci: 'd2d4' }).map((a) => a.san), ['Nf3']);
  assert.equal(alternativeArrow(warned, null, ['e2e4', null, 'd2d4']), 'g1f3'); // the premove already has an arrow there
  assert.equal(alternativeArrow({ ...warned, alts: [] }, null), null);
  assert.equal(alternativeArrow({ turn: 'w', move: 'b7b8q', moveEval: cp(900), alts: [{ uci: 'b7b8r', san: 'b8=R', eval: cp(880) }] }, null), null);
});

test('strip under the board: same secrecy as the card, premove risk and the end of the game', () => {
  const own = { kind: 'own', turn: 'w', move: 'g1f3', san: { move: 'Nf3', reply: 'd5', answer: 'exd5' }, eval: { cp: 0 } };
  const o = { level: 2, coach: null, side: 'w', predict: true };
  const full = stripText(own, o);
  assert.deepEqual([full.san, full.chance], ['Nf3', 50]);
  assert.match(full.line, /d5.*exd5/);
  assert.equal(stripText(own, { ...o, predict: false }).line, '');
  for (const level of [0, 1]) assert.doesNotMatch(JSON.stringify(stripText(own, { ...o, level, coach: { piece: 'knight', from: 'g1', reasons: [] } })), /Nf3|d5/);
  assert.match(stripText(own, { ...o, habit: { san: 'Qh5', uci: 'd1h5' } }).line, /Not Qh5 again/);
  const opp = { kind: 'opponent', turn: 'b', move: 'd7d5', san: { move: 'd5', reply: 'exd5' }, eval: { cp: 0 }, premove: { safe: false, against: 'Nf6' } };
  assert.equal(stripText(opp, o).san, '…d5');
  assert.match(stripText(opp, o).line, /Risky premove exd5/);
  assert.doesNotMatch(stripText(opp, { ...o, level: 1 }).line, /exd5/);
  assert.equal(stripText(opp, { ...o, predict: false }).san, 'Opponent to move');
  const game = { review: { points: [{ ev: { mate: 1, cp: null } }], accuracy: { w: 91.25, b: 60 }, pending: 0 } };
  const over = stripText({ terminal: true }, { ...o, game });
  assert.ok(over.san === 'You won' && over.line.includes('91.3%'));
  assert.equal(stripText({ terminal: true }, { ...o, side: 'b', game: { review: { ...game.review, pending: 2 } } }).san, 'You lost');
  assert.equal(stripText(null, o).san, '');
});

test('arrows stay readable: no second arrow over the hint, numbers apart and off the pieces', () => {
  assert.deepEqual(pathOf('c1g5'), ['d2', 'e3', 'f4', 'g5']);
  assert.deepEqual(pathOf('b1d2'), ['c1', 'd1', 'd2']);
  assert.deepEqual(pathOf('g1f3'), ['g2', 'g3', 'f3']);
  const pick = (move, ...others) => alternativeArrow({ turn: 'w', move, moveEval: { cp: 0 }, alts: others.map((uci) => ({ uci, eval: { cp: 0 } })) }, null);
  assert.equal(pick('b1c3', 'c2c4', 'g1f3'), 'g1f3'); // runs through c3
  assert.equal(pick('c1d2', 'b1d2'), null);           // same target
  assert.equal(pick('c1g5', 'c1e3', 'a2a3'), 'a2a3'); // the same line
  assert.equal(pick('c2c4', 'b1c3'), null);           // ends on the shaft of the hint
  assert.equal(pick('c1d2', 'f1e2'), 'f1e2');
  const placed = [];
  for (const uci of ['e4d5', 'd7d5', 'd5d7', 'b1c3', 'd8d5']) {
    const [a, b] = [uci.slice(0, 2), uci.slice(2)].map((s) => squareCenter(s, false));
    const p = badgeSpot(arrowPoints(a, b), placed);
    for (const q of placed) assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 0.3, uci);
    assert.ok(Math.hypot(p.x - b.x, p.y - b.y) > 0.45 && Math.hypot(p.x - a.x, p.y - a.y) > 0.45, uci);
    placed.push(p);
  }
  const line = arrowPoints(squareCenter('e4', false), squareCenter('d5', false)), three = [];
  for (let i = 0; i < 3; i++) three.push(badgeSpot(line, three));
  three.forEach((p, i) => three.slice(0, i).forEach((q) => assert.ok(Math.hypot(p.x - q.x, p.y - q.y) > 0.3)));
});

test('hint card: the main reason first, the rest on request, no empty card while thinking', () => {
  const r = { kind: 'own', turn: 'w', move: 'g1f3', san: { move: 'Nf3', reply: 'd5', answer: 'exd5' }, eval: { cp: 0 }, alts: [{ uci: 'd2d4', san: 'd4', eval: { cp: 0 } }] };
  const o = { level: 2, coach: { reasons: ['First', 'Second'], piece: 'knight', from: 'g1' }, side: 'w', showWhy: true };
  const short = hintCard(r, { ...o, more: false }).body, long = hintCard(r, { ...o, more: true }).body;
  assert.ok(short.includes('First') && !/Second|exd5|d4/.test(short) && short.includes('data-more'));
  for (const text of ['First', 'Second', 'exd5', 'd4']) assert.ok(long.includes(text), text);
  assert.ok(!hintCard({ ...r, san: { move: 'Nf3' }, alts: [] }, { ...o, coach: { ...o.coach, reasons: ['First'] }, more: false }).body.includes('data-more'));
  assert.equal(hintCard(null, { ...o, pending: { own: true, guess: null } }).san, 'Thinking…');
  assert.equal(hintCard(null, { ...o, pending: { own: false, guess: '…d5' } }).san, '…d5');
  assert.equal(stripText(null, { ...o, predict: true, pending: { own: false, guess: '…d5' } }).san, '…d5');
});
