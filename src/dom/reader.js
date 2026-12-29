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

const classOf = (el) => (el.className && el.className.baseVal != null ? el.className.baseVal : String(el.className || ''));

function parsePieces(els) {
  const out = [];
  for (const el of els) {
    if (el.classList.contains('dragging')) continue;
    const cls = classOf(el);
    const sq = D.pieceSquareRe.exec(cls);
    const ty = D.pieceTypeRe.exec(cls);
    if (!sq || !ty) continue;
    out.push({ type: ty[1], file: +sq[1], rank: +sq[2], el });
  }
  return out;
}

/**
 * Pieces of the board. Measured on desktop: `.piece` children of wc-chess-board. Measured on iPhone in a
 * live game (2026-12-26): none there, although the board element, move list and clocks are found. So also
 * look inside the board's open shadow root, then at `.piece` elements anywhere whose centre lies on the board.
 */
function readPieces(board, rect) {
  let els = board.querySelectorAll(D.piece);
  if (els.length) return { pieces: parsePieces(els), where: 'board', raw: els.length };
  if (board.shadowRoot) {
    els = board.shadowRoot.querySelectorAll(D.piece);
    if (els.length) return { pieces: parsePieces(els), where: 'shadow', raw: els.length };
  }
  const onBoard = [...document.querySelectorAll(D.piece)].filter((el) => {
    const r = el.getBoundingClientRect();
    const cx = r.left + r.width / 2, cy = r.top + r.height / 2;
    return r.width > 0 && cx > rect.left && cx < rect.right && cy > rect.top && cy < rect.bottom;
  });
  return { pieces: parsePieces(onBoard), where: onBoard.length ? 'page' : 'none', raw: onBoard.length };
}

/** Orientation from the rank labels drawn on the board ("1" below "8" means white at the bottom). */
function flippedByCoordinates(board) {
  const roots = [board, board.shadowRoot].filter(Boolean);
  for (const root of roots) {
    const texts = [...root.querySelectorAll('text, .coordinate, [class*="coordinate"]')];
    const one = texts.find((t) => t.textContent.trim() === '1');
    const eight = texts.find((t) => t.textContent.trim() === '8');
    if (!one || !eight) continue;
    const y1 = one.getBoundingClientRect().top, y8 = eight.getBoundingClientRect().top;
    if (y1 !== y8) return y1 < y8;
  }
  return null;
}

/** Colour hint from the classes of a clock element and up to 5 ancestors: true black, false white, null unknown. */
function clockColour(el) {
  for (let n = el, i = 0; n && i < 6; n = n.parentElement, i++) {
    const c = classOf(n).toLowerCase();
    if (/move-time-dark|clock-black|\bblack\b|-black\b|\bdark\b/.test(c)) return true;
    if (/clock-white|\bwhite\b|-white\b|\blight\b/.test(c)) return false;
  }
  return null;
}

/** Clock elements above and below the board with their classes, for the diagnostics trace. */
export function clockClasses(rect) {
  const out = [];
  for (const el of document.querySelectorAll(D.clockCandidates)) {
    if (el.children.length > 3 || parseClock(el.textContent) == null) continue;
    const r = el.getBoundingClientRect();
    if (!r.height) continue;
    const chain = [];
    for (let n = el, i = 0; n && i < 3; n = n.parentElement, i++) chain.push(classOf(n).split(/\s+/).slice(0, 3).join('.'));
    out.push(`${r.top + r.height / 2 < rect.top + rect.height / 2 ? 'top' : 'bottom'}:${chain.join('<')}`);
  }
  return out.slice(0, 4).join(' | ');
}

/**
 * Orientation from the clocks: chess.com marks black's clock container with `move-time-dark`
 * (measured 2026-12-26 on the mobile layout of a bot game). iPhone live games do not mark it;
 * there main.js uses the running clock instead.
 */
function flippedByClocks(rect) {
  let top = null, bottom = null;
  for (const el of document.querySelectorAll(D.clockCandidates)) {
    if (el.children.length > 3 || parseClock(el.textContent) == null) continue;
    const r = el.getBoundingClientRect();
    if (!r.height) continue;
    const dark = clockColour(el);
    if (dark == null) continue;
    if (r.top + r.height / 2 < rect.top + rect.height / 2) top = dark; else bottom = dark;
  }
  if (bottom != null && top != null && bottom !== top) return bottom;
  if (bottom != null && top == null) return bottom;
  if (top != null && bottom == null) return !top;
  return null;
}

/** true when black is at the bottom. Piece geometry, then rank labels, then clock colours, then the class name. */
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
  if (votes !== 0) return { flipped: votes > 0, by: 'pieces' };
  const byCoords = flippedByCoordinates(board);
  if (byCoords != null) return { flipped: byCoords, by: 'coords' };
  const byClocks = flippedByClocks(rect);
  if (byClocks != null) return { flipped: byClocks, by: 'clocks' };
  return { flipped: board.classList.contains(D.flippedClass), by: 'class' };
}

function nodeSan(node) {
  const span = node.querySelector(D.moveNodeText) || node;
  if (!span.querySelector(D.figurine)) return span.textContent.trim();
  const clone = span.cloneNode(true);
  for (const f of clone.querySelectorAll(D.figurine)) f.replaceWith(document.createTextNode(f.getAttribute('data-figurine') || ''));
  return clone.textContent.trim();
}

function readMoveList() {
  const list = document.querySelector(D.moveList);
  if (!list) return { sans: [], browsing: false, browsePly: null, present: false };
  const nodes = [...list.querySelectorAll(D.moveNode)];
  const texts = nodes.map(nodeSan);
  const sans = texts.filter(Boolean);
  const selIdx = nodes.findIndex((n) => n.querySelector('.selected') || n.classList.contains('selected'));
  const browsing = selIdx >= 0 && selIdx < nodes.length - 1;
  return { sans, browsing, browsePly: browsing ? texts.slice(0, selIdx + 1).filter(Boolean).length : null, present: true };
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
  const els = [...board.querySelectorAll(D.highlight), ...(board.shadowRoot ? board.shadowRoot.querySelectorAll(D.highlight) : [])];
  for (const el of els) {
    const m = D.pieceSquareRe.exec(classOf(el));
    if (m) out.push({ file: +m[1], rank: +m[2] });
  }
  return out;
}

/** Short description of the board's children, for the diagnostics trace when no pieces are found. */
function describeBoard(board) {
  const kids = [...board.children].slice(0, 6).map((c) => `${c.tagName.toLowerCase()}${classOf(c) ? '.' + classOf(c).split(/\s+/)[0] : ''}`);
  return `${kids.join(' ') || 'empty'}${board.shadowRoot ? ' +shadow' : ''}, canvas ${board.querySelectorAll('canvas').length}`;
}

const PLAYER_ROW_PX = 48;      // used when the row of the lower player is not found next to the board
const PLAYER_ROW_MAX_PX = 90;  // a taller element holds more than the name and the clock

/** Lowest pixel of the board and the lower player's row with the clock. */
function boardFloor(rect) {
  const row = document.querySelector(D.playerBottom)?.getBoundingClientRect();
  return row && row.height && row.height <= PLAYER_ROW_MAX_PX && row.top >= rect.bottom - 4 ? row.bottom : rect.bottom + PLAYER_ROW_PX;
}

/** One consistent snapshot of everything the analyzer needs, or null if no board is on the page. */
export function readSnapshot() {
  const board = findBoard();
  if (!board) return null;
  const rect = board.getBoundingClientRect();
  const found = readPieces(board, rect);
  const pieces = found.pieces;
  const orient = isFlipped(board, pieces, rect);
  const moves = readMoveList();
  let clockTop = clockIn(document.querySelector(D.playerTop));
  let clockBottom = clockIn(document.querySelector(D.playerBottom));
  if (clockTop == null || clockBottom == null) {
    const g = clocksByGeometry(rect);
    if (clockTop == null) clockTop = g.top;
    if (clockBottom == null) clockBottom = g.bottom;
  }
  return {
    board, rect, flipped: orient.flipped, flippedBy: orient.by,
    rawPieceCount: found.raw, piecesWhere: found.where,
    boardInfo: pieces.length ? '' : describeBoard(board),
    boardCount: document.querySelectorAll(D.board).length,
    bottomColor: orient.flipped ? 'b' : 'w',
    pieces: pieces.map(({ type, file, rank }) => ({ type, file, rank })),
    highlights: readHighlights(board),
    sans: moves.sans, browsing: moves.browsing, browsePly: moves.browsePly, hasMoveList: moves.present,
    clockTop, clockBottom, floor: boardFloor(rect),
  };
}
