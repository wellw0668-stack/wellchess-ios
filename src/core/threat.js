import { Chess } from 'chess.js';
import { scoreValue } from './uci.js';
import { uciToSan } from './position.js';
import { THREAT } from '../config/strength.js';

/** The same position with the other side to move, or null when that is impossible (the mover is in check). */
export function passMove(fen) {
  if (new Chess(fen).inCheck()) return null;
  const f = fen.split(' ');
  f[1] = f[1] === 'w' ? 'b' : 'w';
  f[3] = '-';
  const passed = f.join(' ');
  try { new Chess(passed); } catch { return null; }
  return passed;
}

/**
 * What the opponent would do if we ignored them. ownEval: white-POV evaluation of `fen`, us to move.
 * Returns {uci, san, gain} when it wins at least THREAT.minGainCp, null when there is no such threat,
 * undefined when the search was superseded.
 */
export async function findThreat(engine, fen, ownEval) {
  const passed = passMove(fen);
  if (!passed) return null;
  const r = await engine.search(passed, { mode: 'full', multiPv: 1, movetime: THREAT.searchMs });
  if (r.stale) return undefined;
  const line = r.lines[0];
  if (!line) return null;
  const cap = (v) => Math.max(-2000, Math.min(2000, v));
  const before = scoreValue({ mate: null, ...ownEval }) * (passed.split(' ')[1] === 'w' ? 1 : -1);
  const gain = cap(scoreValue(line)) - cap(before);
  return gain >= THREAT.minGainCp ? { uci: line.pv[0], san: uciToSan(passed, [line.pv[0]])[0], gain } : null;
}
