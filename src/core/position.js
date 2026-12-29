import { Chess } from 'chess.js';

const FILES = 'abcdefgh';

/** pieces: [{type:'wp', file:1..8, rank:1..8}] -> FEN placement field. Rejects impossible boards. */
export function placementFromPieces(pieces) {
  if (!Array.isArray(pieces) || pieces.length === 0 || pieces.length > 32) return null;
  const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
  for (const p of pieces) {
    if (!(p.file >= 1 && p.file <= 8 && p.rank >= 1 && p.rank <= 8)) return null;
    if (!/^[wb][pnbrqk]$/.test(p.type)) return null;
    if (grid[8 - p.rank][p.file - 1]) return null; // two pieces on one square: animation frame, retry later
    const ch = p.type[1];
    grid[8 - p.rank][p.file - 1] = p.type[0] === 'w' ? ch.toUpperCase() : ch;
  }
  const kings = pieces.filter((p) => p.type[1] === 'k');
  if (kings.length !== 2 || kings[0].type[0] === kings[1].type[0]) return null;
  return grid.map((row) => {
    let s = '', empty = 0;
    for (const c of row) {
      if (!c) { empty++; continue; }
      if (empty) { s += empty; empty = 0; }
      s += c;
    }
    return s + (empty || '');
  }).join('/');
}

/** Normalize a move-list SAN token: strip annotations, map figurine letters, unify castling. */
export function normalizeSan(text) {
  let s = String(text).replace(/[\s\u00a0]+/g, '').replace(/[!?]+$/g, '');
  s = s.replace(/0-0-0/g, 'O-O-O').replace(/0-0/g, 'O-O');
  s = s.replace(/[♔♚]/g, 'K').replace(/[♕♛]/g, 'Q').replace(/[♖♜]/g, 'R').replace(/[♗♝]/g, 'B').replace(/[♘♞]/g, 'N').replace(/[♙♟]/g, '');
  return s;
}

// The page is read several times a second, so the last replay is kept and only new moves are added to it.
let last = null; // { sans, game, result }

/** Replay SAN moves. Returns {fen, turn, placement, history (UCI moves), played (clean SAN), fens (before the first move and after each)} or null when a move does not parse. */
export function replay(sans) {
  const extendsLast = last && last.sans.length <= sans.length && last.sans.every((s, i) => s === sans[i]);
  if (extendsLast && last.sans.length === sans.length) return last.result;
  const game = extendsLast ? last.game : new Chess();
  const history = extendsLast ? last.result.history.slice() : [];
  const played = extendsLast ? last.result.played.slice() : [];
  const fens = extendsLast ? last.result.fens.slice() : [game.fen()];
  const from = extendsLast ? last.sans.length : 0;
  last = null; // `game` is about to change; a failed move must not leave it cached
  for (const raw of sans.slice(from)) {
    const san = normalizeSan(raw);
    if (!san) continue;
    let mv;
    try { mv = game.move(san, { strict: false }); } catch { return null; }
    if (!mv) return null;
    history.push(mv.lan);
    played.push(mv.san);
    fens.push(mv.after);
  }
  const fen = game.fen();
  const result = { fen, turn: game.turn(), placement: fen.split(' ')[0], history, played, fens };
  last = { sans: sans.slice(), game, result };
  return result;
}

const TAKEBACK_MAX_PLIES = 4;

/** Whether `cur` continues the game `prev` (both UCI histories): moves were added, or a few were taken back. */
export function isSameGame(prev, cur) {
  if (!prev || !cur) return false;
  const [short, long] = prev.length <= cur.length ? [prev, cur] : [cur, prev];
  if (!short.every((m, i) => m === long[i])) return false;
  if (cur.length >= prev.length) return true;
  return cur.length > 0 && prev.length - cur.length <= TAKEBACK_MAX_PLIES;
}

/**
 * FEN from placement alone (no move list): side to move from last-move highlight,
 * castling from king/rook home squares, no en passant. A side whose king is attacked must be the one to move:
 * Stockfish exits on a position where the other side could take the king, so the board overrules the highlight.
 */
export function fenFromPlacement(placement, sideToMove) {
  const rows = placement.split('/');
  const at = (sq) => {
    const file = FILES.indexOf(sq[0]);
    const rank = +sq[1];
    let col = 0;
    for (const ch of rows[8 - rank]) {
      if (/\d/.test(ch)) { col += +ch; continue; }
      if (col === file) return ch;
      col++;
    }
    return null;
  };
  let castle = '';
  if (at('e1') === 'K') { if (at('h1') === 'R') castle += 'K'; if (at('a1') === 'R') castle += 'Q'; }
  if (at('e8') === 'k') { if (at('h8') === 'r') castle += 'k'; if (at('a8') === 'r') castle += 'q'; }
  const fen = (side) => `${placement} ${side} ${castle || '-'} - 0 1`;
  try {
    const checked = ['w', 'b'].filter((side) => new Chess(fen(side)).inCheck());
    if (checked.length === 2) return null;
    return fen(checked[0] || sideToMove);
  } catch { return null; }
}

/** UCI move list -> SAN list starting at fen. Stops at the first illegal move. */
export function uciToSan(fen, uciMoves) {
  const g = new Chess(fen);
  const out = [];
  for (const u of uciMoves) {
    try {
      const mv = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      out.push(mv.san);
    } catch { break; }
  }
  return out;
}

export function isLegalUci(fen, u) {
  try { new Chess(fen).move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); return true; } catch { return false; }
}

export function fenAfter(fen, uciMoves) {
  const g = new Chess(fen);
  for (const u of uciMoves) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
  return g.fen();
}

export function hasLegalMove(fen) { return new Chess(fen).moves().length > 0; }

export function turnOf(fen) { return fen.split(' ')[1]; }

/**
 * Cheap complexity estimate before searching: 0 simple .. 1 sharp, null when the move is forced.
 * Mobility, available captures and checks raise it; being in check lowers it (few sane replies).
 */
export function complexityOf(fen) {
  let moves;
  try { moves = new Chess(fen).moves({ verbose: true }); } catch { return 0.5; }
  if (moves.length <= 1) return moves.length === 1 ? null : 0;
  const captures = moves.filter((m) => m.captured).length;
  const checks = moves.filter((m) => m.san.includes('+') || m.san.includes('#')).length;
  let c = Math.min(1, Math.max(0, (moves.length - 8) / 32)) * 0.55 + (Math.min(captures, 6) / 6) * 0.3 + (Math.min(checks, 3) / 3) * 0.15;
  if (new Chess(fen).inCheck()) c *= 0.6;
  return Math.min(1, Math.max(0, c));
}
