import { ChessComDom as D } from '../config/chesscom.js';
import { parseClock } from '../core/clock.js';

export function findBoard() {
  const all = [...document.querySelectorAll(D.board)];
  // Prefer the largest visible board (pages can hold thumbnails).
  let best = null, bestArea = 0;
  for (const b of all) {
    const r = b.getBoundingClientRect();
    const area = r.width * r.height;
    if (r.width > 80 && Math.abs(r.width - r.height) < 4 && area > bestArea) { best = b; bestArea = area; }
  }
  return best;
}

function readPieces(board) {
  const out = [];
  for (const el of board.querySelectorAll(D.piece)) {
    if (el.classList.contains('dragging')) continue;
    const cls = el.className && el.className.baseVal != null ? el.className.baseVal : String(el.className);
    const sq = D.pieceSquareRe.exec(cls);
    const ty = D.pieceTypeRe.exec(cls);
    if (!sq || !ty) continue;
    out.push({ type: ty[1], file: +sq[1], rank: +sq[2], el });
  }
  return out;
}

/** true when black is at the bottom. Geometry first (works whatever the class name is), class as fallback. */
function isFlipped(board, pieces, rect) {
  const sq = rect.height / 8;
  let votes = 0;
  for (const p of pieces.slice(0, 6)) {
    const r = p.el.getBoundingClientRect();
    if (!r.height) continue;
    const cy = r.top + r.height / 2;
    const yWhite = rect.top + (8 - p.rank + 0.5) * sq;
    const yBlack = rect.top + (p.rank - 0.5) * sq;
    votes += Math.abs(cy - yWhite) <= Math.abs(cy - yBlack) ? -1 : 1;
  }
  if (votes !== 0) return votes > 0;
  return board.classList.contains(D.flippedClass);
}

function nodeSan(node) {
  const span = node.querySelector(D.moveNodeText) || node;
  const clone = span.cloneNode(true);
  for (const f of clone.querySelectorAll(D.figurine)) f.replaceWith(document.createTextNode(f.getAttribute('data-figurine') || ''));
  return clone.textContent.trim();
}

function readMoveList() {
  const list = document.querySelector(D.moveList);
  if (!list) return { sans: [], browsing: false, present: false };
  const nodes = [...list.querySelectorAll(D.moveNode)];
  const sans = nodes.map(nodeSan).filter(Boolean);
  const selIdx = nodes.findIndex((n) => n.querySelector('.selected') || n.classList.contains('selected'));
  const browsing = selIdx >= 0 && selIdx < nodes.length - 1;
  return { sans, browsing, present: true };
}

function clockIn(container) {
  if (!container) return null;
  for (const el of container.querySelectorAll(D.clockCandidates)) {
    const v = parseClock(el.textContent);
    if (v != null) return v;
  }
  return null;
}

/** Fallback: clock-like text nearest above and below the board. */
function clocksByGeometry(rect) {
  let top = null, bottom = null, dTop = Infinity, dBottom = Infinity;
  for (const el of document.querySelectorAll(D.clockCandidates)) {
    if (el.children.length > 3) continue;
    const v = parseClock(el.textContent);
    if (v == null) continue;
    const r = el.getBoundingClientRect();
    const cy = r.top + r.height / 2;
    if (cy < rect.top + rect.height / 2) { const d = Math.abs(rect.top - cy); if (d < dTop) { dTop = d; top = v; } }
    else { const d = Math.abs(cy - rect.bottom); if (d < dBottom) { dBottom = d; bottom = v; } }
  }
  return { top, bottom };
}

function readHighlights(board) {
  const out = [];
  for (const el of board.querySelectorAll(D.highlight)) {
    const m = D.pieceSquareRe.exec(String(el.className));
    if (m) out.push({ file: +m[1], rank: +m[2] });
  }
  return out;
}

/** One consistent snapshot of everything the analyzer needs, or null if no board is on the page. */
export function readSnapshot() {
  const board = findBoard();
  if (!board) return null;
  const rect = board.getBoundingClientRect();
  const pieces = readPieces(board);
  const flipped = isFlipped(board, pieces, rect);
  const moves = readMoveList();
  let clockTop = clockIn(document.querySelector(D.playerTop));
  let clockBottom = clockIn(document.querySelector(D.playerBottom));
  if (clockTop == null || clockBottom == null) {
    const g = clocksByGeometry(rect);
    if (clockTop == null) clockTop = g.top;
    if (clockBottom == null) clockBottom = g.bottom;
  }
  return {
    board, rect, flipped,
    rawPieceCount: board.querySelectorAll(D.piece).length,
    boardCount: document.querySelectorAll(D.board).length,
    bottomColor: flipped ? 'b' : 'w',
    pieces: pieces.map(({ type, file, rank }) => ({ type, file, rank })),
    highlights: readHighlights(board),
    sans: moves.sans, browsing: moves.browsing, hasMoveList: moves.present,
    clockTop, clockBottom,
  };
}
