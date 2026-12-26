import { buildBook, bookKey } from './book.js';
import { REPERTOIRE } from '../config/repertoire.js';

export const repertoireFor = (side) => REPERTOIRE.filter((r) => r.side === side);
export const repertoireIds = new Set(REPERTOIRE.map((r) => r.id));

const built = new Map();
function bookOf(rep) {
  if (!built.has(rep.id)) built.set(rep.id, buildBook(rep.lines.map((san) => ({ san, w: 1 }))));
  return built.get(rep.id);
}

/** Moves of the chosen openings in this position: [{uci, san, w, names}], most common first. */
export function repertoireMoves(fen, ids) {
  if (!ids || !ids.length) return [];
  const key = bookKey(fen);
  const out = [];
  for (const rep of REPERTOIRE) {
    if (!ids.includes(rep.id)) continue;
    for (const m of bookOf(rep).get(key) || []) {
      const hit = out.find((o) => o.uci === m.uci);
      if (hit) { hit.w += m.w; if (!hit.names.includes(rep.name)) hit.names.push(rep.name); }
      else out.push({ uci: m.uci, san: m.san, w: m.w, names: [rep.name] });
    }
  }
  return out.sort((a, b) => b.w - a.w);
}

/** Weighted random pick, so several chosen openings all get played. */
export function pickWeighted(moves, rng = Math.random) {
  if (!moves.length) return null;
  let r = rng() * moves.reduce((a, m) => a + m.w, 0);
  for (const m of moves) { r -= m.w; if (r <= 0) return m; }
  return moves[moves.length - 1];
}
