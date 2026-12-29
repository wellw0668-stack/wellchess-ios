// Small board model for static facts: who attacks what, what a capture wins, forks, pins.
// chess.js answers "is it legal"; this file answers "why is it good".
export const VALUE = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 100 };
export const PIECE_NAME = { p: 'pawn', n: 'knight', b: 'bishop', r: 'rook', q: 'queen', k: 'king' };

const KNIGHT = [[1, 2], [2, 1], [2, -1], [1, -2], [-1, -2], [-2, -1], [-2, 1], [-1, 2]];
const DIAGONAL = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const STRAIGHT = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const RAYS = { b: DIAGONAL, r: STRAIGHT, q: [...DIAGONAL, ...STRAIGHT] };

export const other = (color) => (color === 'w' ? 'b' : 'w');
const xy = (sq) => [sq.charCodeAt(0) - 97, +sq[1] - 1];
const name = (x, y) => (x >= 0 && x < 8 && y >= 0 && y < 8 ? 'abcdefgh'[x] + (y + 1) : null);

/** Map square -> {type, color}. */
export function boardOf(fen) {
  const board = new Map();
  fen.split(' ')[0].split('/').forEach((row, r) => {
    let x = 0;
    for (const ch of row) {
      if (ch >= '1' && ch <= '8') { x += +ch; continue; }
      board.set(name(x, 7 - r), { type: ch.toLowerCase(), color: ch === ch.toLowerCase() ? 'b' : 'w' });
      x++;
    }
  });
  return board;
}

export const kingOf = (board, color) => { for (const [sq, p] of board) if (p.type === 'k' && p.color === color) return sq; return null; };

/** First occupied square from `sq` along [dx, dy], or null. */
export function firstOn(board, sq, [dx, dy]) {
  let [x, y] = xy(sq);
  for (;;) {
    x += dx; y += dy;
    const s = name(x, y);
    if (!s) return null;
    if (board.has(s)) return s;
  }
}

/** Squares with pieces of `by` that attack `sq`, pins ignored. */
export function attackersOf(board, sq, by) {
  const [x, y] = xy(sq);
  const out = [];
  const add = (s, types) => { const p = s && board.get(s); if (p && p.color === by && types.includes(p.type)) out.push(s); };
  for (const [dx, dy] of KNIGHT) add(name(x + dx, y + dy), 'n');
  for (const [dx, dy] of RAYS.q) add(name(x + dx, y + dy), 'k');
  const back = by === 'w' ? -1 : 1;
  add(name(x - 1, y + back), 'p');
  add(name(x + 1, y + back), 'p');
  for (const d of DIAGONAL) add(firstOn(board, sq, d), 'bq');
  for (const d of STRAIGHT) add(firstOn(board, sq, d), 'rq');
  return out;
}

/** Attackers of `sq` that may really capture there: a move that exposes the own king does not count. */
function capturers(board, sq, by) {
  const king = kingOf(board, by);
  return attackersOf(board, sq, by).filter((from) => {
    const next = new Map(board);
    next.set(sq, next.get(from));
    next.delete(from);
    const k = from === king ? sq : king;
    return !k || !attackersOf(next, k, other(by)).length;
  });
}

/**
 * Material the side `by` wins with best captures on `sq`, in pawns; 0 when capturing does not pay.
 * `first` forces the capturing piece of the first exchange (may be negative then).
 */
export function exchange(board, sq, by, first = null) {
  const victim = board.get(sq);
  if (!victim) return 0;
  const from = first || capturers(board, sq, by).sort((a, b) => VALUE[board.get(a).type] - VALUE[board.get(b).type])[0];
  if (!from) return 0;
  const next = new Map(board);
  next.set(sq, next.get(from));
  next.delete(from);
  const gain = VALUE[victim.type] - exchange(next, sq, other(by));
  return first ? gain : Math.max(0, gain);
}

/** Squares of enemy pieces attacked by the piece on `sq`. */
export function targetsOf(board, sq) {
  const me = board.get(sq);
  const out = [];
  for (const [s, p] of board) if (p.color !== me.color && attackersOf(board, s, me.color).includes(sq)) out.push(s);
  return out;
}

/**
 * Pins and skewers made by the line piece on `sq`: [{kind: 'pin' | 'skewer', front, back}].
 * A pin: the front piece shields something more valuable. A skewer: the more valuable piece stands in front.
 */
export function linesOf(board, sq) {
  const me = board.get(sq);
  const out = [];
  for (const d of RAYS[me.type] || []) {
    const front = firstOn(board, sq, d);
    if (!front || board.get(front).color === me.color) continue;
    const back = firstOn(board, front, d);
    if (!back || board.get(back).color === me.color) continue;
    const f = VALUE[board.get(front).type], b = VALUE[board.get(back).type];
    if (b > f && b > VALUE[me.type] && f >= 3) out.push({ kind: 'pin', front, back });
    else if (f > b && f > VALUE[me.type] && b >= 3) out.push({ kind: 'skewer', front, back });
  }
  return out;
}
