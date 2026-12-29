import { Chess } from 'chess.js';
import { boardOf } from '../core/tactics.js';
import { GLOW_DEFS, drawArrows, drawMark, el, squareCenter } from './arrows.js';
import { pieceSvg } from './pieces.js';
import { COLORS } from './styles.js';

const at = (c, scale = 1) => `translate(${c.x - 0.5 * scale}px, ${c.y - 0.5 * scale}px) scale(${scale / 45})`;
const FILES = 'abcdefgh';
const PROMOTIONS = ['q', 'n', 'r', 'b'];

/** Small board inside the panel. onMove(uci) fires for a legal move; the owner decides what happens next. */
export class MiniBoard {
  constructor(host, onMove = null) {
    this.onMove = onMove;
    this.svg = el('svg', { viewBox: '0 0 8 8', class: 'mb', role: 'img', 'aria-label': 'Chess board' });
    this.svg.appendChild(el('defs', {})).innerHTML = GLOW_DEFS;
    for (let i = 0; i < 64; i++) this.svg.appendChild(el('rect', { x: i % 8, y: i >> 3, width: 1, height: 1, class: ((i % 8) + (i >> 3)) % 2 ? 'sq-d' : 'sq-l' }));
    this.under = this.svg.appendChild(el('g', {}));
    this.pieces = this.svg.appendChild(el('g', {}));
    this.over = this.svg.appendChild(el('g', {}));
    host.appendChild(this.svg);
    this.state = { fen: null, flipped: false, last: null, arrows: [], mark: null, interactive: false };
    this.picked = null;
    this.promo = null; // {from, to}: a pawn waits for the choice of its new piece
    this.svg.addEventListener('pointerdown', (e) => this._down(e));
    this.svg.addEventListener('pointermove', (e) => this._move(e));
    this.svg.addEventListener('pointerup', (e) => this._up(e));
    this.svg.addEventListener('pointercancel', () => { this.drag = null; this._drawPieces(); });
  }

  /** Changes only the given fields: {fen, flipped, last: UCI, arrows, mark, interactive, hint: square}. The last move is animated when the position changes. */
  set(next) {
    const moved = next.fen && this.state.fen && next.fen !== this.state.fen && next.last ? next.last : null;
    this.state = { ...this.state, hint: null, ...next };
    this.picked = null;
    this.promo = null;
    this.drag = null;
    this._drawPieces();
    this._drawMarks();
    if (moved) this._glide(moved);
  }

  _drawPieces() {
    const { fen, flipped } = this.state;
    this.pieces.replaceChildren();
    this.svg.dataset.flipped = flipped;
    if (!fen) return;
    for (const [sq, p] of boardOf(fen)) {
      const g = el('g', { 'data-sq': sq });
      g.style.transform = at(squareCenter(sq, flipped));
      g.innerHTML = pieceSvg(p.type, p.color);
      this.pieces.appendChild(g);
    }
  }

  _glide(uci) {
    const g = this.pieces.querySelector(`[data-sq="${uci.slice(2, 4)}"]`);
    if (!g || !g.animate || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const f = this.state.flipped;
    this.pieces.appendChild(g); // above the piece it takes
    g.animate([{ transform: at(squareCenter(uci.slice(0, 2), f)) }, { transform: at(squareCenter(uci.slice(2, 4), f)) }], { duration: 190, easing: 'cubic-bezier(.3,.7,.2,1)' });
  }

  _drawMarks() {
    const { fen, flipped, last, arrows, mark, hint } = this.state;
    this.under.replaceChildren();
    this.over.replaceChildren();
    const fill = (sq, cls) => { const c = squareCenter(sq, flipped); this.under.appendChild(el('rect', { x: c.x - 0.5, y: c.y - 0.5, width: 1, height: 1, class: cls })); };
    if (last) { fill(last.slice(0, 2), 'sq-last'); fill(last.slice(2, 4), 'sq-last'); }
    if (hint) fill(hint, 'sq-pick');
    if (this.picked) {
      fill(this.picked, 'sq-pick');
      const pieces = boardOf(fen);
      for (const sq of new Set(this._targets(this.picked).map((m) => m.to))) {
        const c = squareCenter(sq, flipped);
        this.over.appendChild(pieces.has(sq) ? el('circle', { cx: c.x, cy: c.y, r: 0.44, class: 'dot-take' }) : el('circle', { cx: c.x, cy: c.y, r: 0.15, class: 'dot-go' }));
      }
    }
    this.over.appendChild(drawArrows(arrows, flipped, true));
    if (mark) this.over.appendChild(drawMark(mark, flipped));
    if (this.promo) {
      this.over.appendChild(el('rect', { x: 0, y: 0, width: 8, height: 8, class: 'promo-dim' }));
      const color = fen.split(' ')[1];
      for (const [sq, type] of this._promoSquares()) {
        const c = squareCenter(sq, flipped);
        this.over.appendChild(el('rect', { x: c.x - 0.5, y: c.y - 0.5, width: 1, height: 1, class: 'promo-sq' }));
        const g = el('g', {});
        g.style.transform = at(c);
        g.innerHTML = pieceSvg(type, color);
        this.over.appendChild(g);
      }
    }
  }

  /** Squares of the promotion choice, from the last rank towards the middle: queen, knight, rook, bishop. */
  _promoSquares() {
    const { to } = this.promo, step = to[1] === '8' ? -1 : 1;
    return PROMOTIONS.map((type, i) => [to[0] + (+to[1] + i * step), type]);
  }

  _targets(sq) { return new Chess(this.state.fen).moves({ square: sq, verbose: true }); }

  _square(e) {
    const r = this.svg.getBoundingClientRect();
    const x = Math.floor(((e.clientX - r.left) / r.width) * 8), y = Math.floor(((e.clientY - r.top) / r.height) * 8);
    if (x < 0 || x > 7 || y < 0 || y > 7) return null;
    return this.state.flipped ? FILES[7 - x] + (y + 1) : FILES[x] + (8 - y);
  }

  _try(to) {
    const m = this.picked && this._targets(this.picked).filter((t) => t.to === to);
    if (!m || !m.length) return false;
    this.picked = null;
    if (m[0].promotion) { this.promo = { from: m[0].from, to }; this._drawPieces(); this._drawMarks(); return true; }
    this.onMove(m[0].from + to);
    return true;
  }

  _down(e) {
    if (!this.state.interactive || !this.onMove) return;
    const sq = this._square(e);
    if (!sq) return;
    e.preventDefault();
    if (this.promo) {
      const choice = this._promoSquares().find(([s]) => s === sq), { from, to } = this.promo;
      this.promo = null;
      if (choice) this.onMove(from + to + choice[1]); else this._drawMarks();
      return;
    }
    if (this._try(sq)) return;
    const again = this.picked === sq;
    this.picked = this._targets(sq).length ? sq : null;
    this.drag = this.picked ? { sq, again, moved: false, x: e.clientX, y: e.clientY } : null;
    if (this.drag) try { this.svg.setPointerCapture(e.pointerId); } catch { /* the finger is already up */ }
    this._drawMarks();
  }

  _move(e) {
    const d = this.drag;
    if (!d) return;
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return;
    d.moved = true;
    const r = this.svg.getBoundingClientRect();
    const g = this.pieces.querySelector(`[data-sq="${d.sq}"]`);
    if (!g) return;
    if (g !== this.pieces.lastChild) this.pieces.appendChild(g);
    g.style.transform = at({ x: ((e.clientX - r.left) / r.width) * 8, y: ((e.clientY - r.top) / r.height) * 8 - 0.35 }, 1.25);
  }

  _up(e) {
    const d = this.drag;
    this.drag = null;
    if (!d) return;
    if (d.moved) { if (!this._try(this._square(e))) { this.picked = null; this._drawPieces(); this._drawMarks(); } } else if (d.again) { this.picked = null; this._drawMarks(); }
  }
}

export const BOARD_CSS = `
.mb { display: block; width: 100%; aspect-ratio: 1; border-radius: 12px; touch-action: none; user-select: none; -webkit-user-select: none; box-shadow: 0 0 0 1px rgba(255,255,255,.22), 0 0 34px rgba(255,255,255,.1); overflow: hidden; }
.sq-l { fill: #6b717e; } .sq-d { fill: #363a44; }
.sq-last { fill: rgba(255,255,255,.2); }
.sq-pick { fill: rgba(255,255,255,.42); }
.promo-dim { fill: rgba(8,8,10,.55); } .promo-sq { fill: #8b92a1; stroke: #fff; stroke-width: .03; }
.dot-go { fill: rgba(255,255,255,.8); }
.dot-take { fill: none; stroke: rgba(255,255,255,.85); stroke-width: .07; }
.pc-w .b { fill: #fff; stroke: #14161b; stroke-width: 1.5; stroke-linejoin: round; }
.pc-w .l { fill: none; stroke: #14161b; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; } .pc-w .d { fill: #14161b; }
.pc-b .b { fill: #101217; stroke: #e6e9f0; stroke-width: 1.5; stroke-linejoin: round; }
.pc-b .l { fill: none; stroke: #e6e9f0; stroke-width: 1.4; stroke-linecap: round; stroke-linejoin: round; } .pc-b .d { fill: ${COLORS.glow}; }
.mb .trace { stroke-dasharray: 1; animation: wcTrace .3s cubic-bezier(.3,.7,.2,1) both; }
.mb .tip { animation: wcIn .14s ease-out .2s both; }
.mb .land { display: none; }
@keyframes wcIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes wcTrace { from { stroke-dashoffset: 1; } to { stroke-dashoffset: 0; } }
`;
