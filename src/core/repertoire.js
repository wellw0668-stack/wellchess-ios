import { Chess } from 'chess.js';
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

const PREVIEW_PLIES = 12;

/** Start of the main line of an opening: {name, side, text: '1. e4 c6 2. d4 …' with no break after a number, fen after it, last: UCI}. */
export function openingPreview(id) {
  const rep = REPERTOIRE.find((r) => r.id === id), g = new Chess();
  const moves = rep.lines[0].split(' ').slice(0, PREVIEW_PLIES).map((san) => g.move(san));
  return { name: rep.name, side: rep.side, fen: g.fen(), last: moves.at(-1).lan, text: moves.map((m, i) => (i % 2 ? m.san : `${i / 2 + 1}.\u00A0${m.san}`)).join(' ') };
}

/** Weighted random pick, so several chosen openings all get played. */
export function pickWeighted(moves, rng = Math.random) {
  if (!moves.length) return null;
  let r = rng() * moves.reduce((a, m) => a + m.w, 0);
  for (const m of moves) { r -= m.w; if (r <= 0) return m; }
  return moves[moves.length - 1];
}
