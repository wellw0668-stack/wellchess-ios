// chess.com DOM layout used by the reader.
// Measured 2026-12-26 on https://www.chess.com/play/computer (desktop Chromium, guest, 10 min game).
// Live-game pages (/game/live/...) and the mobile layout inside WKWebView were NOT measured:
// the reader falls back to geometry-based clock search so a different clock class still works.
export const ChessComDom = {
  board: 'wc-chess-board',                       // measured: <wc-chess-board class="board" id="board-play-computer">
  piece: '.piece',                               // measured: class="piece wp square-52"
  pieceSquareRe: /\bsquare-(\d)(\d)\b/,          // measured: square-<file 1..8><rank 1..8>
  pieceTypeRe: /\b([wb][pnbrqk])\b/,             // measured: wp, bn, bk ...
  highlight: '.highlight',                       // measured: "highlight square-47" marks last-move squares
  flippedClass: 'flipped',                       // NOT measured (was not playing black); orientation is taken from geometry first
  moveList: 'wc-simple-move-list, wc-vertical-move-list, vertical-move-list, .move-list', // measured: wc-simple-move-list
  moveNode: '.node.main-line-ply',               // measured: <div data-node="0-2" class="node white-move main-line-ply">
  moveNodeText: '.node-highlight-content',       // measured: <span class="node-highlight-content ...">Nf3 </span>
  figurine: '[data-figurine]',                   // NOT measured on this build (text notation was active); known chess.com figurine markup
  playerTop: '.board-layout-top',                // measured: clock text inside .board-layout-top .move-time-content
  playerBottom: '.board-layout-bottom',          // measured: clock text inside .board-layout-bottom .move-time-content
  clockCandidates: '.move-time-content, .clock-time-monster, [class*="clock-time"], [class*="clock"]',
};
