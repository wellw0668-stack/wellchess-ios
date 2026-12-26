import { turnOf } from './position.js';

/**
 * Which colour sits at the bottom, from which clock is running.
 * prev/cur: { fen, top, bottom } with clock values in seconds, read one tick apart.
 * Only a tick in the same position counts: right after a move the previous mover's clock can still change
 * (increment, last decrement), which would point the wrong way.
 * Returns 'w' | 'b' | null.
 */
export function bottomColourByClock(prev, cur) {
  if (!prev || !cur || prev.fen !== cur.fen) return null;
  if (![prev.top, prev.bottom, cur.top, cur.bottom].every(Number.isFinite)) return null;
  const dBottom = prev.bottom - cur.bottom, dTop = prev.top - cur.top;
  const turn = turnOf(cur.fen);
  const other = turn === 'w' ? 'b' : 'w';
  if (dBottom > 0 && dTop === 0) return turn;
  if (dTop > 0 && dBottom === 0) return other;
  return null;
}
