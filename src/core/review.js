import { Chess } from 'chess.js';
import { isSacrifice } from './explain.js';

/**
 * Live review of the game from one evaluation per position (white's point of view).
 * Win chance, move accuracy and the 5/10/15-point thresholds follow the formulas lichess publishes.
 * chess.com does not publish its own, so the numbers will differ from its Game Review.
 */
const MARKS = [[15, '??'], [10, '?'], [5, '?!']];
export const MISTAKES = ['?!', '?', '??'];
// A brilliant move: the engine's own choice, a sound sacrifice, in a game that is not decided yet. Design values.
const BRILLIANT = { maxDrop: 2, decided: 90, lost: 40 };
const EXCELLENT_DROP = 2;
const GRADE_OF = { '!!': 'brilliant', '?!': 'inaccuracy', '?': 'mistake', '??': 'blunder' };

/** White's winning chance, 0..100. */
export function winChance(ev) {
  const cp = ev.mate != null ? (ev.mate > 0 ? 1000 : -1000) : Math.max(-1000, Math.min(1000, ev.cp));
  return 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);
}

export function moveAccuracy(drop) {
  return Math.max(0, Math.min(100, 103.1668 * Math.exp(-0.04354 * drop) - 3.1669));
}

/** Evaluation of a finished position, or null while there are legal moves. */
export function terminalEval(fen) {
  const g = new Chess(fen);
  if (g.isCheckmate()) return { mate: g.turn() === 'w' ? -1 : 1 };
  return g.moves().length ? null : { cp: 0 };
}

/**
 * sans: moves played; evals[i]: evaluation after i moves ({cp | mate, best: engine's move there or undefined}), undefined while unknown.
 * game: {fens, history} of the same game, needed to recognize the engine's move and sacrifices.
 * mark is '!!' | '?!' | '?' | '??' | null; grade is 'brilliant' | 'best' | 'excellent' | 'good' | 'inaccuracy' | 'mistake' | 'blunder'.
 * Returns {points: [{ply, win, ev}], moves: [{ply, side, san, drop, mark, grade}], accuracy: {w, b}, counts: {w, b}, grades: {w, b}, pending}.
 */
export function reviewGame(sans, evals, game = null) {
  const points = [], moves = [];
  const acc = { w: [], b: [] };
  const counts = { w: { '?!': 0, '?': 0, '??': 0 }, b: { '?!': 0, '?': 0, '??': 0 } };
  const grades = { w: {}, b: {} };
  let pending = 0;
  for (let ply = 0; ply <= sans.length; ply++) {
    const ev = evals[ply];
    if (!ev) { pending++; continue; }
    const win = winChance(ev);
    points.push({ ply, win, ev });
    if (!ply || !evals[ply - 1]) continue;
    const side = ply % 2 ? 'w' : 'b';
    const change = win - winChance(evals[ply - 1]);
    const drop = Math.max(0, side === 'w' ? -change : change);
    const hit = MARKS.find(([min]) => drop >= min);
    let mark = hit ? hit[1] : null;
    if (mark) counts[side][mark]++;
    const uci = game && game.history[ply - 1];
    const isBest = !!uci && evals[ply - 1].best === uci;
    if (isBest && drop <= BRILLIANT.maxDrop) {
      const chance = side === 'w' ? win : 100 - win;
      const before = winChance(evals[ply - 1]);
      if (chance >= BRILLIANT.lost && (side === 'w' ? before : 100 - before) < BRILLIANT.decided && isSacrifice(game.fens[ply - 1], uci)) mark = '!!';
    }
    const grade = mark ? GRADE_OF[mark] : isBest ? 'best' : drop <= EXCELLENT_DROP ? 'excellent' : 'good';
    grades[side][grade] = (grades[side][grade] || 0) + 1;
    acc[side].push(moveAccuracy(drop));
    moves.push({ ply, side, san: sans[ply - 1], drop, mark, grade });
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return { points, moves, accuracy: { w: mean(acc.w), b: mean(acc.b) }, counts, grades, pending };
}

export const moveNumber = (ply) => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}`;
