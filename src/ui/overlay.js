import { OVERLAY_CSS, COLORS } from './styles.js';
import { evalBarFraction, formatEval } from '../core/uci.js';

const NS = 'http://www.w3.org/2000/svg';
// Units are board squares (the SVG viewBox is 8x8).
const STYLE = {
  move:   { color: COLORS.glow,    width: 0.19, head: 0.46, headW: 0.5,  opacity: 0.96, dash: null,        glow: true,  target: true },
  reply:  { color: COLORS.reply,   width: 0.13, head: 0.36, headW: 0.38, opacity: 0.88, dash: null,        glow: false, target: false },
  answer: { color: COLORS.premove, width: 0.13, head: 0.36, headW: 0.38, opacity: 0.92, dash: '0.2 0.13', glow: false, target: false },
  risky:  { color: COLORS.warn,    width: 0.13, head: 0.36, headW: 0.38, opacity: 0.92, dash: '0.2 0.13', glow: false, target: false },
};
const OUTLINE = 0.075; // dark rim so white arrows stay visible on light squares

/** Square "e4" -> center in 0..8 board units for the given orientation. */
export function squareCenter(sq, flipped) {
  const f = sq.charCodeAt(0) - 97, r = +sq[1] - 1;
  return flipped ? { x: 7 - f + 0.5, y: r + 0.5 } : { x: f + 0.5, y: 7 - r + 0.5 };
}

/** Polyline for a move: knight moves bend once (long leg first), others are straight. */
export function arrowPoints(a, b) {
  const dx = Math.abs(b.x - a.x), dy = Math.abs(b.y - a.y);
  const knight = (dx === 1 && dy === 2) || (dx === 2 && dy === 1);
  if (!knight) return [a, b];
  return [a, dx > dy ? { x: b.x, y: a.y } : { x: a.x, y: b.y }, b];
}

const el = (tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

export class Overlay {
  constructor() {
    this.host = document.createElement('div');
    this.host.setAttribute('data-wellchess', 'overlay');
    const root = this.host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${OVERLAY_CSS}</style><div class="wc-ov"><div class="wc-bar"><i></i></div><div class="wc-bar-label"></div><svg viewBox="0 0 8 8"></svg></div>`;
    this.ov = root.querySelector('.wc-ov');
    this.svg = root.querySelector('svg');
    this.bar = root.querySelector('.wc-bar');
    this.barFill = this.bar.querySelector('i');
    this.barLabel = root.querySelector('.wc-bar-label');
    this.rectKey = '';
    this.drawKey = '';
  }

  attach() { if (!this.host.isConnected) document.documentElement.appendChild(this.host); }

  setRect(rect) {
    const key = `${rect.left | 0},${rect.top | 0},${rect.width | 0}`;
    if (key === this.rectKey) return;
    this.rectKey = key;
    Object.assign(this.ov.style, { left: `${rect.left}px`, top: `${rect.top}px`, width: `${rect.width}px`, height: `${rect.height}px`, display: rect.width ? 'block' : 'none' });
  }

  hide() { this.ov.style.display = 'none'; this.rectKey = ''; }

  /** arrows: [{uci, kind, label}] kind in move|reply|answer|risky (a premove that fails against another reply). ev: white-POV eval or null.
   *  mark: {sq, text} for the last move, or null. threat: square the opponent aims at, or null. */
  draw({ arrows, mark = null, threat = null, flipped, ev, showArrows, showBar }) {
    const visible = showArrows ? arrows.filter((a) => a.uci) : [];
    const key = JSON.stringify([visible, mark, threat, flipped]);
    if (key !== this.drawKey) {
      // Fade in only a new hint; the prediction arrows that arrive later must not make it blink.
      const main = visible[0] ? visible[0].uci : '';
      const fresh = main !== this.mainKey;
      this.mainKey = main;
      this.drawKey = key;
      this.svg.replaceChildren();
      if (threat) {
        const c = squareCenter(threat, flipped);
        this.svg.appendChild(el('circle', { cx: c.x, cy: c.y, r: 0.43, fill: 'none', stroke: 'rgba(0,0,0,0.6)', 'stroke-width': 0.13 }));
        this.svg.appendChild(el('circle', { class: 'threat', cx: c.x, cy: c.y, r: 0.43, fill: 'none', stroke: COLORS.reply, 'stroke-width': 0.07 }));
      }
      if (visible.length) {
        this.svg.appendChild(el('defs', {})).innerHTML =
          `<filter id="wcGlow" x="-50%" y="-50%" width="200%" height="200%">
             <feGaussianBlur in="SourceAlpha" stdDeviation="0.09" result="b"/>
             <feFlood flood-color="#ffffff" flood-opacity="0.85"/><feComposite in2="b" operator="in" result="g"/>
             <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
           </filter>`;
        const layer = el('g', fresh ? { class: 'enter' } : {});
        // Weaker arrows first so the main hint sits on top.
        for (const a of [...visible].reverse()) layer.appendChild(this._arrow(a.uci, STYLE[a.kind], flipped, a.label));
        this.svg.appendChild(layer);
      }
      if (mark) this.svg.appendChild(this._mark(mark, flipped));
    }
    const barOn = !!(showBar && ev);
    this.bar.style.display = barOn ? 'block' : 'none';
    this.barLabel.style.display = barOn ? 'block' : 'none';
    if (barOn) {
      const white = evalBarFraction(ev);
      // White's share grows from white's side of the board.
      Object.assign(this.barFill.style, flipped ? { top: '0', bottom: 'auto', height: `${white * 100}%` } : { bottom: '0', top: 'auto', height: `${white * 100}%` });
      this.barLabel.textContent = formatEval(ev);
      const whiteBetter = ev.mate != null ? ev.mate > 0 : ev.cp >= 0;
      Object.assign(this.barLabel.style, whiteBetter !== flipped ? { bottom: '4px', top: 'auto' } : { top: '4px', bottom: 'auto' });
    }
  }

  /** Badge in the top right corner of the square, like an annotation in a chess book. */
  _mark({ sq, text }, flipped) {
    const c = squareCenter(sq, flipped);
    const cx = Math.min(7.78, c.x + 0.36), cy = Math.max(0.22, c.y - 0.36);
    const g = el('g', {});
    g.appendChild(el('circle', { cx, cy, r: 0.21, fill: text === '??' ? COLORS.reply : COLORS.warn, stroke: '#08080a', 'stroke-width': 0.04 }));
    const t = el('text', { x: cx, y: cy + 0.085, 'text-anchor': 'middle', 'font-size': 0.24, 'font-weight': 900, fill: '#08080a', 'font-family': '-apple-system, system-ui, sans-serif' });
    t.textContent = text;
    g.appendChild(t);
    return g;
  }

  _arrow(uci, st, flipped, label) {
    const a = squareCenter(uci.slice(0, 2), flipped);
    const b = squareCenter(uci.slice(2, 4), flipped);
    const pts = arrowPoints(a, b);
    const last = pts[pts.length - 2];
    const dx = b.x - last.x, dy = b.y - last.y, len = Math.hypot(dx, dy);
    const ux = dx / len, uy = dy / len;
    const tip = { x: b.x - ux * 0.1, y: b.y - uy * 0.1 };
    const base = { x: tip.x - ux * st.head, y: tip.y - uy * st.head };
    // Body: from just off the origin centre to the head base.
    const first = pts[1];
    const fl = Math.hypot(first.x - a.x, first.y - a.y);
    const start = { x: a.x + ((first.x - a.x) / fl) * 0.2, y: a.y + ((first.y - a.y) / fl) * 0.2 };
    const body = [start, ...pts.slice(1, -1), base].map((p) => `${p.x.toFixed(3)},${p.y.toFixed(3)}`).join(' ');
    const hw = st.headW / 2;
    const head = `${tip.x},${tip.y} ${base.x - uy * hw},${base.y + ux * hw} ${base.x + uy * hw},${base.y - ux * hw}`;

    const g = el('g', { opacity: st.opacity });
    if (st.target) {
      const tx = Math.floor(b.x), ty = Math.floor(b.y);
      g.appendChild(el('rect', { x: tx + 0.06, y: ty + 0.06, width: 0.88, height: 0.88, rx: 0.12, fill: 'rgba(255,255,255,0.10)', stroke: 'rgba(255,255,255,0.85)', 'stroke-width': 0.035 }));
    }
    const dash = st.dash ? { 'stroke-dasharray': st.dash } : {};
    // Dark rim underneath.
    g.appendChild(el('polyline', { points: body, fill: 'none', stroke: 'rgba(0,0,0,0.55)', 'stroke-width': st.width + OUTLINE * 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...dash }));
    g.appendChild(el('polygon', { points: head, fill: 'rgba(0,0,0,0.55)', stroke: 'rgba(0,0,0,0.55)', 'stroke-width': OUTLINE * 2, 'stroke-linejoin': 'round' }));
    // Colour on top.
    const top = el('g', st.glow ? { filter: 'url(#wcGlow)' } : {});
    top.appendChild(el('polyline', { points: body, fill: 'none', stroke: st.color, 'stroke-width': st.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...dash }));
    top.appendChild(el('polygon', { points: head, fill: st.color, stroke: st.color, 'stroke-width': 0.02, 'stroke-linejoin': 'round' }));
    g.appendChild(top);

    if (label) {
      // Badge in the destination square's corner nearest the arrow's origin side, kept inside the board.
      const cx = Math.min(7.8, Math.max(0.2, b.x + (ux >= 0 ? 0.3 : -0.3)));
      const cy = Math.min(7.8, Math.max(0.2, b.y - 0.3));
      g.appendChild(el('circle', { cx, cy, r: 0.16, fill: '#08080a', stroke: st.color, 'stroke-width': 0.035 }));
      const t = el('text', { x: cx, y: cy + 0.062, 'text-anchor': 'middle', 'font-size': 0.18, 'font-weight': 800, fill: st.color, 'font-family': '-apple-system, system-ui, sans-serif' });
      t.textContent = label;
      g.appendChild(t);
    }
    return g;
  }
}
