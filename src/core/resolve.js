import { placementFromPieces, replay, fenFromPlacement } from './position.js';

export const START_PLACEMENT = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR';

/**
 * Snapshot -> position. Prefers move-list replay (exact castling / en passant / side to move)
 * and accepts it only when it matches the pieces on the board.
 * Returns {fen, source, sideKnown, plies, history} or {error}. history (UCI moves from the start) is null without a move list.
 */
export function resolvePosition(snap) {
  const placement = placementFromPieces(snap.pieces);
  if (!placement) {
    // No readable pieces at all (measured on iPhone live games): the move list alone gives the position.
    // With some pieces read but an inconsistent placement it is a mid-animation frame instead: wait.
    if (snap.pieces.length === 0 && snap.hasMoveList) {
      if (!snap.sans.length) return { fen: `${START_PLACEMENT} w KQkq - 0 1`, source: 'start-list', sideKnown: true, plies: 0, history: [] };
      const r = replay(snap.sans);
      if (r) return { fen: r.fen, source: 'moves-only', sideKnown: true, plies: r.history.length, history: r.history, played: r.played, fens: r.fens };
      return { error: 'moves-unreadable' };
    }
    return { error: 'board-unreadable' };
  }

  if (snap.sans.length) {
    const r = replay(snap.sans);
    if (r && r.placement === placement) return { fen: r.fen, source: 'moves', sideKnown: true, plies: r.history.length, history: r.history, played: r.played, fens: r.fens };
  } else if (placement === START_PLACEMENT) {
    return { fen: `${START_PLACEMENT} w KQkq - 0 1`, source: 'start', sideKnown: true, plies: 0, history: [] };
  }

  // Fallback: placement + last-move highlight.
  let side = null;
  for (const h of snap.highlights) {
    const p = snap.pieces.find((x) => x.file === h.file && x.rank === h.rank);
    if (p) { side = p.type[0] === 'w' ? 'b' : 'w'; break; }
  }
  const sideKnown = side != null;
  if (!side) side = snap.bottomColor;
  const fen = fenFromPlacement(placement, side);
  if (!fen) return { error: 'illegal-position' };
  return { fen, source: 'board', sideKnown, plies: null, history: null };
}
