import { Chess } from 'chess.js';
import { BOOK_LINES, BOOK } from '../config/book.js';

/** Position key without move counters, so transpositions share an entry. */
export const bookKey = (fen) => fen.split(' ').slice(0, 4).join(' ');

/** SAN lines -> Map(key -> [{uci, san, w}]). Throws on an illegal line. */
export function buildBook(lines = BOOK_LINES) {
  const book = new Map();
  for (const line of lines) {
    const g = new Chess();
    for (const san of line.san.split(/\s+/)) {
      const key = bookKey(g.fen());
      let mv;
      try { mv = g.move(san); } catch { throw new Error(`book line illegal at "${san}": ${line.san}`); }
      const entry = book.get(key) || [];
      const uci = mv.from + mv.to + (mv.promotion || '');
      const hit = entry.find((e) => e.uci === uci);
      if (hit) hit.w += line.w; else entry.push({ uci, san: mv.san, w: line.w });
      book.set(key, entry);
    }
  }
  for (const entry of book.values()) entry.sort((a, b) => b.w - a.w);
  return book;
}

let cached = null;
export function bookMoves(fen) {
  if (!cached) cached = buildBook();
  return cached.get(bookKey(fen)) || [];
}

/** Piecewise-linear lookup in [[x, y], ...]. */
export function interp(table, x) {
  if (x <= table[0][0]) return table[0][1];
  for (let i = 1; i < table.length; i++) {
    if (x <= table[i][0]) {
      const [x0, y0] = table[i - 1], [x1, y1] = table[i];
      return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
    }
  }
  return table[table.length - 1][1];
}

/** How many plies from the start the book may play for this rating, capped by the user setting. */
export function bookDepth(elo, userMaxPlies) {
  return Math.min(userMaxPlies, Math.round(interp(BOOK.depthAt, elo)));
}

/** Weighted pick; weights raised to 1/temperature (higher temperature = more varied). */
export function pickBook(moves, elo, rng = Math.random) {
  if (!moves.length) return null;
  const t = interp(BOOK.temperature, elo);
  const ws = moves.map((m) => Math.pow(m.w, 1 / t));
  let r = rng() * ws.reduce((a, b) => a + b, 0);
  for (let i = 0; i < moves.length; i++) { r -= ws[i]; if (r <= 0) return moves[i]; }
  return moves[moves.length - 1];
}
