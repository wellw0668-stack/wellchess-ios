import { OVERLAY_CSS, COLORS } from './styles.js';
import { GLOW_DEFS, drawArrow, drawArrows, drawMark, el, squareCenter } from './arrows.js';
import { evalBarFraction } from '../core/uci.js';

export class Overlay {
  constructor() {
    this.host = document.createElement('div');
    this.host.setAttribute('data-wellchess', 'overlay');
    const root = this.host.attachShadow({ mode: 'closed' });
    root.innerHTML = `<style>${OVERLAY_CSS}</style><div class="wc-ov"><div class="wc-bar"><i></i></div><svg viewBox="0 0 8 8"></svg></div>`;
    this.ov = root.querySelector('.wc-ov');
    this.svg = root.querySelector('svg');
    this.bar = root.querySelector('.wc-bar');
    this.barFill = this.bar.querySelector('i');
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

  /** arrows: [{uci, kind, label}] kind in move|reply|answer|risky (a premove that fails against another reply)|alt (second choice)|played (review). ev: white-POV eval or null.
   *  mark: {sq, text} for the last move, or null. threat: the opponent's threatened move (UCI), or null.
   *  theme: changes when arrows must be redrawn in another style.
   *  nudge: square of the piece to move when the move itself is hidden, or null. */
  draw({ arrows, theme = '', mark = null, threat = null, nudge = null, flipped, ev, showArrows, showBar }) {
    const visible = showArrows ? arrows.filter((a) => a.uci) : [];
    const key = JSON.stringify([visible, mark, threat, nudge, flipped, theme]);
    if (key !== this.drawKey) {
      // Fade in only a new hint; the prediction arrows that arrive later must not make it blink.
      const main = visible[0] ? visible[0].uci : '';
      const fresh = main !== this.mainKey;
      this.mainKey = main;
      this.drawKey = key;
      this.svg.replaceChildren();
      if (threat) {
        const c = squareCenter(threat.slice(2, 4), flipped);
        if (!visible.some((v) => v.uci === threat)) this.svg.appendChild(drawArrow(threat, 'threat', flipped));
        this.svg.appendChild(el('circle', { cx: c.x, cy: c.y, r: 0.43, fill: 'none', stroke: 'rgba(0,0,0,0.6)', 'stroke-width': 0.13 }));
        this.svg.appendChild(el('circle', { class: 'threat', cx: c.x, cy: c.y, r: 0.43, fill: 'none', stroke: COLORS.reply, 'stroke-width': 0.07 }));
      }
      if (visible.length) {
        this.svg.appendChild(el('defs', {})).innerHTML = GLOW_DEFS;
        const layer = drawArrows(visible, flipped, fresh);
        if (fresh) layer.setAttribute('class', 'enter');
        this.svg.appendChild(layer);
      }
      if (nudge) {
        const c = squareCenter(nudge, flipped);
        for (const cls of ['nudge', 'nudge late']) this.svg.appendChild(el('circle', { class: cls, cx: c.x, cy: c.y, r: 0.46, fill: 'none', stroke: COLORS.glow, 'stroke-width': 0.06 }));
        this.svg.appendChild(el('rect', { x: c.x - 0.45, y: c.y - 0.45, width: 0.9, height: 0.9, rx: 0.14, fill: 'rgba(255,255,255,0.16)', stroke: COLORS.glow, 'stroke-width': 0.045 }));
      }
      if (mark) this.svg.appendChild(drawMark(mark, flipped));
    }
    const barOn = !!(showBar && ev);
    this.bar.style.display = barOn ? 'block' : 'none';
    if (barOn) {
      const white = evalBarFraction(ev);
      // White's share grows from white's side of the board.
      Object.assign(this.barFill.style, flipped ? { top: '0', bottom: 'auto', height: `${white * 100}%` } : { bottom: '0', top: 'auto', height: `${white * 100}%` });
    }
  }
}
