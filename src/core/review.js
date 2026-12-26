import { Chess } from 'chess.js';

/**
 * Live review of the game from one evaluation per position (white's point of view).
 * Win chance, move accuracy and the 5/10/15-point thresholds follow the formulas lichess publishes.
 * chess.com does not publish its own, so the numbers will differ from its Game Review.
 */
const MARKS = [[15, '??'], [10, '?'], [5, '?!']];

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
 * sans: moves played; evals[i]: evaluation after i moves, undefined while unknown.
 * Returns {points: [{ply, win, ev}], moves: [{ply, side, san, drop, mark}], accuracy: {w, b}, counts: {w, b}, pending}.
 */
export function reviewGame(sans, evals) {
  const points = [], moves = [];
  const acc = { w: [], b: [] };
  const counts = { w: { '?!': 0, '?': 0, '??': 0 }, b: { '?!': 0, '?': 0, '??': 0 } };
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
    const mark = hit ? hit[1] : null;
    if (mark) counts[side][mark]++;
    acc[side].push(moveAccuracy(drop));
    moves.push({ ply, side, san: sans[ply - 1], drop, mark });
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return { points, moves, accuracy: { w: mean(acc.w), b: mean(acc.b) }, counts, pending };
}

export const moveNumber = (ply) => `${Math.ceil(ply / 2)}${ply % 2 ? '.' : '…'}`;
