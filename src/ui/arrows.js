import { COLORS } from './styles.js';

const NS = 'http://www.w3.org/2000/svg';
// Units are board squares (the SVG viewBox is 8x8).
export const ARROW = {
  move:   { color: COLORS.glow,    width: 0.19, head: 0.46, headW: 0.5,  opacity: 0.96, dash: null,        glow: true,  target: true },
  reply:  { color: COLORS.reply,   width: 0.09, head: 0.3,  headW: 0.32, opacity: 0.8,  dash: null,        glow: false, target: false },
  answer: { color: COLORS.premove, width: 0.09, head: 0.3,  headW: 0.32, opacity: 0.85, dash: '0.16 0.13', glow: false, target: false },
  threat: { color: COLORS.reply,   width: 0.06, head: 0.24, headW: 0.26, opacity: 0.8,  dash: '0.02 0.12', glow: false, target: false, rim: 0.025 },
  played: { color: '#8A909C',      width: 0.09, head: 0.3,  headW: 0.32, opacity: 0.75, dash: null,        glow: false, target: false },
  alt:    { color: COLORS.glow,    width: 0.07, head: 0.25, headW: 0.27, opacity: 0.45, dash: null,        glow: false, target: false },
  risky:  { color: COLORS.warn,    width: 0.09, head: 0.3,  headW: 0.32, opacity: 0.85, dash: '0.16 0.13', glow: false, target: false },
};
// The user's choice for the main arrow; the other colours carry meaning and stay.
export const ARROW_COLORS = { white: '#FFFFFF', mint: '#9CF5D0', violet: '#CDBBFF' };
export const ARROW_SIZES = { slim: 0.72, normal: 1, bold: 1.25 };
let theme = { color: ARROW_COLORS.white, size: 1 };
export function setArrowTheme(color, size) { theme = { color: ARROW_COLORS[color], size: ARROW_SIZES[size] }; }

const OUTLINE = 0.055; // dark rim so white arrows stay visible on light squares
const BADGE_R = 0.15;
export const GLOW_DEFS = `<filter id="wcGlow" x="-50%" y="-50%" width="200%" height="200%">
  <feGaussianBlur in="SourceAlpha" stdDeviation="0.09" result="b"/>
  <feFlood flood-color="#ffffff" flood-opacity="0.85"/><feComposite in2="b" operator="in" result="g"/>
  <feMerge><feMergeNode in="g"/><feMergeNode in="SourceGraphic"/></feMerge>
</filter>`;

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

export const el = (tag, attrs) => {
  const e = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  return e;
};

/** Badge in the top right corner of the square, like an annotation in a chess book. */
export function drawMark({ sq, text }, flipped) {
  const c = squareCenter(sq, flipped);
  const cx = Math.min(7.78, c.x + 0.36), cy = Math.max(0.22, c.y - 0.36);
  const g = el('g', {});
  g.appendChild(el('circle', { cx, cy, r: 0.21, fill: text === '??' ? COLORS.reply : text === '!!' ? COLORS.glow : COLORS.warn, stroke: '#08080a', 'stroke-width': 0.04 }));
  const t = el('text', { x: cx, y: cy + 0.085, 'text-anchor': 'middle', 'font-size': 0.24, 'font-weight': 900, fill: '#08080a', 'font-family': '-apple-system, system-ui, sans-serif' });
  t.textContent = text;
  g.appendChild(t);
  return g;
}

const styleOf = (kind) => { const kindStyle = ARROW[kind]; return { ...kindStyle, color: kind === 'move' || kind === 'alt' ? theme.color : kindStyle.color, width: kindStyle.width * theme.size, headW: kindStyle.headW * theme.size, head: kindStyle.head * (0.5 + theme.size / 2) }; };

/**
 * Where the number of an arrow goes: on its own shaft, so it hides no piece, and clear of the numbers placed before.
 * pts: arrowPoints(); placed: [{x, y}]. A bent knight arrow carries it on the last leg.
 */
export function badgeSpot(pts, placed) {
  const [a, b] = pts.slice(-2), len = Math.hypot(b.x - a.x, b.y - a.y);
  const at = (t) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
  const free = (p) => placed.every((q) => Math.hypot(p.x - q.x, p.y - q.y) >= 2 * BADGE_R + 0.04);
  // Half a square before the target is its edge; closer would cover the piece that stands there.
  // Beside the shaft when other arrows run along the same short line.
  const beside = (d) => { const m = at(0.5); return { x: m.x - ((b.y - a.y) / len) * d, y: m.y + ((b.x - a.x) / len) * d }; };
  const spots = [...[0.5, 1 - 0.5 / len, 0.5 / len, 0.35, 0.65].map(at), beside(0.36), beside(-0.36)];
  return spots.find(free) || spots[0];
}

function drawBadge({ x, y }, label, color) {
  const g = el('g', { class: 'num' });
  g.appendChild(el('circle', { cx: x, cy: y, r: BADGE_R, fill: '#08080a', stroke: color, 'stroke-width': 0.03 }));
  const t = el('text', { x, y: y + 0.06, 'text-anchor': 'middle', 'font-size': 0.175, 'font-weight': 800, fill: color, 'font-family': '-apple-system, system-ui, sans-serif' });
  t.textContent = label;
  g.appendChild(t);
  return g;
}

/** All arrows [{uci, kind, label}], the most important first, with their numbers above every arrow. animate: draw the main one like drawArrow. */
export function drawArrows(list, flipped, animate = false) {
  const layer = el('g', {}), placed = [];
  for (const a of [...list].reverse()) layer.appendChild(drawArrow(a.uci, a.kind, flipped, animate && a.kind === 'move'));
  for (const a of list) {
    if (!a.label) continue;
    const spot = badgeSpot(arrowPoints(squareCenter(a.uci.slice(0, 2), flipped), squareCenter(a.uci.slice(2, 4), flipped)), placed);
    placed.push(spot);
    layer.appendChild(drawBadge(spot, a.label, styleOf(a.kind).color));
  }
  return layer;
}

/** kind: a key of ARROW. animate draws the arrow from the piece to the target once. */
export function drawArrow(uci, kind, flipped, animate = false) {
  const st = styleOf(kind);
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

  const g = el('g', { opacity: st.opacity, 'data-uci': uci });
  if (st.target) {
    const tx = Math.floor(b.x), ty = Math.floor(b.y);
    g.appendChild(el('rect', { x: tx + 0.06, y: ty + 0.06, width: 0.88, height: 0.88, rx: 0.12, fill: 'rgba(255,255,255,0.10)', stroke: 'rgba(255,255,255,0.85)', 'stroke-width': 0.035 }));
  }
  const rim = (st.rim ?? OUTLINE) * 2;
  const dash = st.dash ? { 'stroke-dasharray': st.dash } : {};
  // Dark rim underneath.
  g.appendChild(el('polyline', { points: body, fill: 'none', stroke: 'rgba(0,0,0,0.55)', 'stroke-width': st.width + rim, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...dash }));
  g.appendChild(el('polygon', { points: head, fill: 'rgba(0,0,0,0.55)', stroke: 'rgba(0,0,0,0.55)', 'stroke-width': rim, 'stroke-linejoin': 'round' }));
  // Colour on top.
  const top = el('g', st.glow ? { filter: 'url(#wcGlow)' } : {});
  top.appendChild(el('polyline', { points: body, fill: 'none', stroke: st.color, 'stroke-width': st.width, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', ...dash, ...(animate ? { class: 'trace', pathLength: 1 } : {}) }));
  top.appendChild(el('polygon', { points: head, fill: st.color, stroke: st.color, 'stroke-width': 0.02, 'stroke-linejoin': 'round', ...(animate ? { class: 'tip' } : {}) }));
  g.appendChild(top);
  if (animate) g.appendChild(el('circle', { class: 'land', cx: b.x, cy: b.y, r: 0.5, fill: 'none', stroke: COLORS.glow, 'stroke-width': 0.05 }));
  return g;
}
