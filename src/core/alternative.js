import { ALTERNATIVE } from '../config/strength.js';
import { scoreValue } from './uci.js';

/** Other candidates worth showing: without the move the user is being warned about. habit: core/explorer.js habitAt or null. */
export const otherMoves = (r, habit) => (r.alts || []).filter((a) => !habit || a.uci !== habit.uci);

/** Squares a piece passes on its way as the arrow is drawn, target included; a knight goes along its long leg first. */
export function pathOf(uci) {
  const [f, r, tf, tr] = [uci.charCodeAt(0), +uci[1], uci.charCodeAt(2), +uci[3]];
  const df = tf - f, dr = tr - r, out = [];
  const name = (a, b) => String.fromCharCode(a) + b;
  if (Math.abs(df * dr) === 2) {
    const wide = Math.abs(df) === 2;
    return [wide ? name(f + df / 2, r) : name(f, r + dr / 2), wide ? name(tf, r) : name(f, tr), name(tf, tr)];
  }
  const n = Math.max(Math.abs(df), Math.abs(dr));
  for (let i = 1; i <= n; i++) out.push(name(f + (df / n) * i, r + (dr / n) * i));
  return out;
}

/** The two arrows would run over each other on some square. */
function clashes(alt, hint) {
  const taken = pathOf(hint);
  return pathOf(alt).some((sq) => taken.includes(sq));
}

/**
 * UCI of the other good move to draw on the board, or null. Unlike the text list an arrow shows no evaluation,
 * so a move clearly worse than the hint gets none, nor does one that would blur the arrow of the hint. drawn: UCI moves that already have an arrow; one on the same squares would hide under it.
 */
export function alternativeArrow(r, habit, drawn = []) {
  const hint = r.moveEval || r.eval;
  if (!hint) return null;
  const s = r.turn === 'w' ? 1 : -1;
  const value = (ev) => scoreValue({ cp: ev.cp == null ? null : ev.cp * s, mate: ev.mate == null ? null : ev.mate * s });
  const taken = new Set([r.move, ...drawn].filter(Boolean).map((m) => m.slice(0, 4)));
  const found = otherMoves(r, habit).find((a) => !taken.has(a.uci.slice(0, 4)) && !clashes(a.uci, r.move) && value(hint) - value(a.eval) <= ALTERNATIVE.maxLossCp);
  return found ? found.uci : null;
}
