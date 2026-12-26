import { PANEL_CSS } from './styles.js';
import { UI_ELO_MIN, UI_ELO_MAX, LOW_MODEL_CALIBRATION, ENGINE_ELO_MIN } from '../config/strength.js';
import { formatEval } from '../core/uci.js';
import iconUrl from '../assets/icon-160.png';
import { nativeCmd } from '../diag.js';
import { moveNumber } from '../core/review.js';
import { averageAccuracy } from '../core/games.js';
import { repertoireFor } from '../core/repertoire.js';

const POOLS = [['auto', 'Auto'], ['bullet', 'Bullet'], ['blitz', 'Blitz'], ['rapid', 'Rapid']];
const TABS = [['play', 'Play'], ['review', 'Review'], ['openings', 'Openings'], ['view', 'View'], ['more', 'More']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const SIDES = [['auto', 'Auto'], ['w', 'White'], ['b', 'Black']];
const POOL_NAME = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid' };
const MODE_NAME = { native: 'UCI_Elo', low: 'model', full: 'max', book: 'book', repertoire: 'opening' };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const risky = (r) => !!(r.premove && !r.premove.safe);
function premoveNote(r) {
  if (!r.premove) return '';
  if (risky(r)) return `<div class="line warn">⚠\uFE0E Risky${r.premove.against ? `: bad against ${esc(r.premove.against)}` : ''}</div>`;
  return r.premove.checked ? '<div class="line ok">Checked against other replies</div>' : '';
}

export class Panel {
  /** onSide('w' | 'b' | null): the user named their colour for this game, or went back to detection. */
  constructor(settings, onChange, onSide) {
    this.s = settings;
    this.onChange = onChange;
    this.onSide = onSide;
    this.pool = 'rapid';
    this.host = document.createElement('div');
    this.host.setAttribute('data-wellchess', 'panel');
    this.root = this.host.attachShadow({ mode: 'closed' });
    this.root.innerHTML = `<style>${PANEL_CSS}</style>${this._html()}`;
    this.$ = (sel) => this.root.querySelector(sel);
    this._bind();
    this._applySettings();
  }

  attach() {
    if (this.host.isConnected) return;
    document.documentElement.appendChild(this.host);
    this._placeFab();
  }

  _html() {
    return `<div class="root">
  <button class="fab" aria-label="WellChess"><img src="${iconUrl}" alt=""><span class="badge">⚡</span></button>
  <div class="mini"></div>
  <div class="panel" role="dialog" aria-label="WellChess">
    <div class="head">
      <img src="${iconUrl}" alt="">
      <div class="brand"><b>WellChess</b><div class="status"><i></i><span class="st-text">Looking for a board…</span></div></div>
      <div class="sw master" role="switch" tabindex="0" aria-label="Hints"></div>
      <button class="x" aria-label="Close">×</button>
    </div>

    <div class="tabs" role="tablist">${TABS.map(([k, n]) => `<button class="tab" role="tab" data-tab="${k}">${n}</button>`).join('')}</div>

    <div class="body">
    <div class="page" data-page="play">
      <div class="card">
        <div class="label lbl-main">Best move</div>
        <div class="main"><div class="san muted">—</div><div class="pill">0.0</div></div>
        <div class="lines"></div>
        <div class="threat-line"></div>
      </div>

      <div class="sec">
        <div class="row"><div><div class="title">Playing strength</div><div class="sub sub-pool">chess.com rating</div></div><div class="elo">1200</div></div>
        <div class="chips">${POOLS.map(([k, n]) => `<button class="chip" data-pool="${k}">${n}</button>`).join('')}</div>
        <div class="step"><button class="stp" data-step="-50" aria-label="Minus 50">−</button>
          <input class="elo-range" type="range" aria-label="Rating" min="${UI_ELO_MIN}" max="${UI_ELO_MAX}" step="25">
          <button class="stp" data-step="50" aria-label="Plus 50">+</button></div>
        <div class="eff">—</div>
      </div>

      <div class="sec">
        <div class="title">I play</div>
        <div class="sub sub-side"></div>
        <div class="chips">${SIDES.map(([k, n]) => `<button class="chip" data-myside="${k}">${n}</button>`).join('')}</div>
      </div>

      <div class="sec">
        <div class="tg" data-k="pressure.enabled" role="switch" tabindex="0"><div><div class="title">Time pressure mode</div><div class="sub">Less time: weaker and faster, like a human</div></div><div class="sw"></div></div>
      </div>

      <div class="foot">
        <div class="stat"><b class="f-depth">—</b><span>depth</span></div>
        <div class="stat"><b class="f-nps">—</b><span>kN/s</span></div>
        <div class="stat"><b class="f-mode">—</b><span>mode</span></div>
      </div>
    </div>

    <div class="page" data-page="review">
      <div class="sec">
        <div class="row"><div class="title">Game flow</div><div class="sub rv-note"></div></div>
        <div class="rv-read"></div>
        <div class="rv-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="White winning chances by move"></svg><div class="rv-dots"></div><i class="rv-cur"></i></div>
        <div class="ticks"><span>start</span><span class="rv-last"></span></div>
      </div>
      <div class="rv-sides">${[['w', 'White'], ['b', 'Black']].map(([side, label]) => `
        <div class="sec"><div class="title rv-name-${side}">${label}</div><div class="rv-acc rv-acc-${side}">—</div><div class="sub">accuracy</div><div class="rv-cnt rv-cnt-${side}"></div></div>`).join('')}
      </div>
      <div class="sec"><div class="title">Mistakes</div><div class="rv-list"></div></div>
      <div class="sec"><div class="row"><div class="title">My games</div><div class="row"><span class="count gm-avg"></span><button class="link gm-clear">Clear</button></div></div><div class="gm-list"></div></div>
      <div class="note">?! inaccuracy, ? mistake, ?? blunder. Accuracy uses the lichess formulas, so it differs from chess.com Game Review.</div>
    </div>

    <div class="page" data-page="openings">
      ${[['w', 'As White'], ['b', 'As Black']].map(([side, label]) => `
      <div class="sec">
        <div class="row"><div class="title">${label}</div><div class="row"><span class="count v-rep-${side}"></span><button class="link rep-clear" data-side="${side}">Reset</button></div></div>
        <div class="chips wrap">${repertoireFor(side).map((r) => `<button class="chip" data-rep="${r.id}" data-side="${side}">${esc(r.name)}</button>`).join('')}</div>
      </div>`).join('')}
      <div class="note">Hints follow the chosen line while your opponent stays in it. Pick several or none.</div>
      <div class="sec">
        <div class="tg" data-k="book" role="switch" tabindex="0"><div><div class="title">Opening book</div><div class="sub">Theory for the first moves. Lower ratings leave it earlier</div></div><div class="sw"></div></div>
        <div class="kv"><span>Book ends at</span><b class="v-book"></b></div>
        <input class="r-book" type="range" aria-label="Book limit" min="2" max="30" step="1">
      </div>
    </div>

    <div class="page" data-page="view">
      <div class="sec">
        <div class="tg" data-k="showArrows" role="switch" tabindex="0"><div><div class="title">Arrows on the board</div><div class="sub">White arrow: your move</div></div><div class="sw"></div></div>
        <div class="tg" data-k="predict" role="switch" tabindex="0"><div><div class="title">Opponent's move and premove</div><div class="sub">Rose arrow: expected reply. Blue: premove. Amber: risky premove</div></div><div class="sw"></div></div>
        <div class="tg" data-k="marks" role="switch" tabindex="0"><div><div class="title">Last move rating</div><div class="sub">?!, ? and ?? badges on the board, for both sides</div></div><div class="sw"></div></div>
        <div class="tg" data-k="threats" role="switch" tabindex="0"><div><div class="title">Opponent's threats</div><div class="sub">Ring on the square they are aiming at</div></div><div class="sw"></div></div>
        <div class="tg" data-k="voice" role="switch" tabindex="0"><div><div class="title">Voice</div><div class="sub">Says your move aloud</div></div><div class="sw"></div></div>
        <div class="tg" data-k="haptic" role="switch" tabindex="0"><div><div class="title">Vibration</div><div class="sub">When the hint is ready</div></div><div class="sw"></div></div>
        <div class="tg" data-k="showEvalBar" role="switch" tabindex="0"><div><div class="title">Evaluation bar</div><div class="sub">Bar at the edge of the board</div></div><div class="sw"></div></div>
      </div>
    </div>

    <div class="page" data-page="more">
      <div class="sec adv">
        <div class="adv-h"><div class="title">Fine tuning</div><span>›</span></div>
        <div class="adv-b">
          <div class="kv"><span>Time pressure starts at</span><b class="v-thr"></b></div>
          <input class="r-thr" type="range" aria-label="Time pressure threshold" min="30" max="300" step="5">
          <div class="kv"><span>Strength loss at zero</span><b class="v-drop"></b></div>
          <input class="r-drop" type="range" aria-label="Strength loss" min="0" max="600" step="10">
          <div class="kv"><span>Scale offset (<span class="v-offpool"></span>)</span><b class="v-off"></b></div>
          <input class="r-off" type="range" aria-label="Scale offset" min="-600" max="600" step="10">
          <div class="note n-cal"></div>
        </div>
      </div>

      <div class="sec adv diag">
        <div class="adv-h diag-h"><div class="title">Diagnostics</div><span>›</span></div>
        <div class="adv-b">
          <div class="tg t-adblock" role="switch" tabindex="0"><div><div class="title">Block ads</div><div class="sub">Saves memory: without it iOS may unload the bots page</div></div><div class="sw"></div></div>
          <div class="title" style="margin-top:10px">Now</div>
          <div class="diag-live"></div>
          <div class="title" style="margin-top:10px">Log</div>
          <div class="diag-list"></div>
          <div class="diag-btns"><button class="chip d-reload">Reload page</button><button class="chip d-clear">Clear log</button></div>
        </div>
      </div>
    </div>
    </div>
  </div>
</div>`;
  }

  _bind() {
    const fab = this.$('.fab');
    let drag = null, longTimer = null, longFired = false;
    fab.addEventListener('pointerdown', (e) => {
      fab.setPointerCapture(e.pointerId);
      const r = fab.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moved: false };
      longFired = false;
      longTimer = setTimeout(() => { longFired = true; this._set('enabled', !this.s.enabled); if (navigator.vibrate) navigator.vibrate(15); }, 650);
    });
    fab.addEventListener('pointermove', (e) => {
      if (!drag) return;
      if (!drag.moved && Math.hypot(e.clientX - drag.x0, e.clientY - drag.y0) > 8) { drag.moved = true; clearTimeout(longTimer); }
      if (drag.moved) { this.s.fab = { x: e.clientX - drag.dx, y: e.clientY - drag.dy }; this._placeFab(); }
    });
    const end = () => {
      clearTimeout(longTimer);
      if (!drag) return;
      const wasDrag = drag.moved;
      drag = null;
      if (wasDrag) { this.onChange(this.s, 'fab'); this._placePanel(); return; }
      if (!longFired) this._set('panelOpen', !this.s.panelOpen);
    };
    fab.addEventListener('pointerup', end);
    fab.addEventListener('pointercancel', () => { clearTimeout(longTimer); drag = null; });

    this.$('.x').addEventListener('click', () => this._set('panelOpen', false));
    this.$('.master').addEventListener('click', () => this._set('enabled', !this.s.enabled));
    this.$('.t-adblock').addEventListener('click', () => {
      const st = this.diag && this.diag.nativeState;
      if (st) nativeCmd('adblock', { on: !st.adblock });
    });
    for (const tg of this.root.querySelectorAll('.tg[data-k]')) {
      tg.addEventListener('click', () => {
        const k = tg.dataset.k;
        if (k === 'pressure.enabled') { this.s.pressure.enabled = !this.s.pressure.enabled; this._changed('pressure'); }
        else this._set(k, !this.s[k]);
      });
    }
    for (const el of this.root.querySelectorAll('[role=switch]')) {
      el.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); el.click(); } });
    }
    for (const t of this.root.querySelectorAll('.tab')) {
      t.addEventListener('click', () => { this._set('tab', t.dataset.tab); this.$('.body').scrollTop = 0; });
    }
    for (const c of this.root.querySelectorAll('.chip[data-myside]')) {
      c.addEventListener('click', () => this.onSide(c.dataset.myside === 'auto' ? null : c.dataset.myside));
    }
    for (const b of this.root.querySelectorAll('.stp')) {
      b.addEventListener('click', () => {
        this.s.elo[this.pool] = Math.min(UI_ELO_MAX, Math.max(UI_ELO_MIN, this.s.elo[this.pool] + +b.dataset.step));
        this._changed('elo');
      });
    }
    for (const b of this.root.querySelectorAll('.rep-clear')) {
      b.addEventListener('click', () => { this.s.repertoire[b.dataset.side] = []; this._changed('repertoire'); });
    }
    for (const c of this.root.querySelectorAll('.chip[data-pool]')) c.addEventListener('click', () => this._set('pool', c.dataset.pool));
    for (const c of this.root.querySelectorAll('.chip[data-rep]')) {
      c.addEventListener('click', () => {
        const ids = this.s.repertoire[c.dataset.side];
        const i = ids.indexOf(c.dataset.rep);
        if (i >= 0) ids.splice(i, 1); else ids.push(c.dataset.rep);
        this._changed('repertoire');
      });
    }
    this.$('.elo-range').addEventListener('input', (e) => { this.s.elo[this.pool] = +e.target.value; this._changed('elo', true); });
    this.$('.elo-range').addEventListener('change', () => this._changed('elo'));
    this.$('.adv:not(.diag) .adv-h').addEventListener('click', () => this._set('advancedOpen', !this.s.advancedOpen));
    this.$('.diag-h').addEventListener('click', () => { this.$('.diag').classList.toggle('open'); this._renderDiag(); this._placePanel(); });
    this.$('.d-reload').addEventListener('click', () => { if (!nativeCmd('reload')) location.reload(); });
    this.$('.d-clear').addEventListener('click', () => this.diag && this.diag.clear());
    this.$('.r-thr').addEventListener('input', (e) => { this.s.pressure.thresholdSec = +e.target.value; this._changed('pressure', true); });
    this.$('.r-drop').addEventListener('input', (e) => { this.s.pressure.maxEloDrop = +e.target.value; this._changed('pressure', true); });
    this.$('.r-off').addEventListener('input', (e) => { this.s.scaleOffset[this.pool] = +e.target.value; this._changed('offset', true); });
    this.$('.r-book').addEventListener('input', (e) => { this.s.bookMaxPlies = +e.target.value; this._changed('book', true); });
    for (const r of ['.r-thr', '.r-drop', '.r-off', '.r-book']) this.$(r).addEventListener('change', () => this._changed('pressure'));
    this.$('.gm-clear').addEventListener('click', () => this.onChange(this.s, 'clear-games'));
    const plot = this.$('.rv-plot');
    const point = (e) => { const r = plot.getBoundingClientRect(); this._readPoint((e.clientX - r.left) / r.width); };
    plot.addEventListener('pointerdown', point);
    plot.addEventListener('pointermove', point);
    plot.addEventListener('pointerleave', () => this._readPoint(null));
    window.addEventListener('resize', () => { this._placeFab(); this._placePanel(); });
  }

  _set(k, v) { this.s[k] = v; this._changed(k); }

  /** live=true while a slider is moving: redraw only, analysis restarts on release. */
  _changed(reason, live = false) {
    this._applySettings();
    this.onChange(this.s, reason, live);
  }

  _placeFab() {
    const fab = this.$('.fab');
    const vw = window.innerWidth, vh = window.innerHeight;
    const p = this.s.fab || { x: vw - 74, y: vh - 150 };
    p.x = Math.min(Math.max(6, p.x), vw - 64);
    p.y = Math.min(Math.max(6, p.y), vh - 64);
    fab.style.left = `${p.x}px`;
    fab.style.top = `${p.y}px`;
    const mini = this.$('.mini');
    const onRight = p.x + 29 > vw / 2;
    mini.style.top = `${p.y + 10}px`;
    mini.style.left = onRight ? 'auto' : `${p.x + 66}px`;
    mini.style.right = onRight ? `${vw - p.x + 8}px` : 'auto';
  }

  _updateMini() {
    const r = this.lastResult;
    const mini = this.$('.mini');
    const show = !!(r && r.move && this.s.enabled && !this.s.panelOpen);
    mini.classList.toggle('show', show);
    if (!show) return;
    const ev = r.eval ? `<em>${esc(formatEval(r.eval))}</em>` : '';
    if (r.kind === 'own') {
      mini.innerHTML = `<b>${esc(r.san.move)}</b>${r.san.answer && this.s.predict ? `<span>→ ${esc(r.san.answer)}</span>` : ''}${ev}`;
    } else {
      mini.innerHTML = this.s.predict && r.san.reply
        ? `<b class="opp">${r.turn === 'b' ? '…' : ''}${esc(r.san.move)}</b><span${risky(r) ? ' class="risk"' : ''}>premove ${esc(r.san.reply)}${risky(r) ? ' ⚠\uFE0E' : ''}</span>${ev}`
        : ev;
      if (!mini.innerHTML) mini.classList.remove('show');
    }
  }

  _placePanel() {
    const panel = this.$('.panel');
    const vw = window.innerWidth, vh = window.innerHeight;
    if (vw < 520) { panel.classList.add('sheet'); return; }
    panel.classList.remove('sheet');
    const f = this.$('.fab').getBoundingClientRect();
    const w = Math.min(352, vw - 20);
    const h = Math.min(panel.scrollHeight || 600, vh * 0.78);
    let x = f.left + f.width / 2 > vw / 2 ? f.left - w - 12 : f.right + 12;
    x = Math.min(Math.max(10, x), vw - w - 10);
    let y = Math.min(Math.max(10, f.top + f.height - h), vh - h - 10);
    panel.style.left = `${x}px`;
    panel.style.top = `${y}px`;
  }

  setPool(pool, auto) {
    if (this.pool === pool && this.poolAuto === auto) return; // called on every tick
    this.pool = pool;
    this.poolAuto = auto;
    this._applySettings();
  }

  /** Colour in use, and whether it was chosen by hand or is still only a guess. Called on every tick. */
  setSide(manual, side, guess = false) {
    const key = `${manual}|${side}|${guess}`;
    if (key === this.sideKey) return;
    this.sideKey = key;
    for (const c of this.root.querySelectorAll('.chip[data-myside]')) c.classList.toggle('on', c.dataset.myside === (manual || 'auto'));
    for (const [c, label] of [['w', 'White'], ['b', 'Black']]) this.$(`.rv-name-${c}`).textContent = c === side ? `${label} · you` : label;
    const name = side === 'b' ? 'Black' : 'White';
    this.$('.sub-side').textContent = manual ? 'Set manually until the game ends'
      : !side ? 'Detected from the board'
      : guess ? `Assuming ${name} for now. The running clock will confirm it` : `Detected: ${name}`;
  }

  /** rv: reviewGame() result or null when there is no move list. */
  setReview(rv) {
    this.review = rv;
    const pts = rv ? rv.points : [];
    const total = Math.max(1, rv ? rv.points.length + rv.pending - 1 : 1);
    this.rvTotal = total;
    const x = (p) => ((p.ply / total) * 100).toFixed(2), y = (p) => (100 - p.win).toFixed(2);
    const line = pts.map((p) => `${x(p)},${y(p)}`).join(' ');
    this.$('.rv-plot svg').innerHTML = `<line x1="0" x2="100" y1="50" y2="50" class="mid"/>` + (pts.length > 1
      ? `<polygon points="${x(pts[0])},100 ${line} ${x(pts[pts.length - 1])},100"/><polyline points="${line}"/>` : '');
    const errors = rv ? rv.moves.filter((m) => m.mark) : [];
    this.$('.rv-dots').innerHTML = errors.filter((m) => m.mark !== '?!').map((m) => {
      const p = pts.find((q) => q.ply === m.ply);
      return `<i class="${m.mark === '??' ? 'bad' : ''}" style="left:${x(p)}%;top:${y(p)}%"></i>`;
    }).join('');
    this.$('.rv-last').textContent = rv && total > 1 ? `move ${Math.ceil(total / 2)}` : '';
    this.$('.rv-note').textContent = !rv ? 'No move list' : rv.pending ? `evaluating, left: ${rv.pending}` : '';
    for (const side of ['w', 'b']) {
      const a = rv && rv.accuracy[side];
      this.$(`.rv-acc-${side}`).textContent = a == null ? '—' : `${a.toFixed(1)}%`;
      this.$(`.rv-cnt-${side}`).innerHTML = ['?!', '?', '??'].map((k) => `<span><b>${k}</b> ${rv ? rv.counts[side][k] : 0}</span>`).join('');
    }
    this.$('.rv-list').innerHTML = errors.length
      ? errors.slice().reverse().map((m) => `<div class="line"><span class="rv-m${m.mark === '??' ? ' bad' : ''}">${m.mark}</span>${moveNumber(m.ply)} ${esc(m.san)}<b>−${Math.round(m.drop)}%</b></div>`).join('')
      : '<div class="sub">None yet</div>';
    this._readPoint(null);
  }

  /** games: journal entries, newest first. */
  setGames(games) {
    const avg = averageAccuracy(games);
    this.$('.gm-avg').textContent = avg == null ? '' : `average ${avg.toFixed(1)}%`;
    this.$('.gm-clear').style.display = games.length ? '' : 'none';
    this.$('.gm-list').innerHTML = games.length ? games.map((g) => {
      const d = new Date(g.id), two = (n) => String(n).padStart(2, '0');
      return `<div class="line">${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())} · ${g.side === 'w' ? 'White' : 'Black'} · moves: ${Math.ceil(g.plies / 2)}<b>${g.own.toFixed(1)}%</b></div>`;
    }).join('') : '<div class="sub">A game appears here after move five</div>';
  }

  /** threat: {san} or null. */
  setThreat(threat) {
    const el = this.$('.threat-line');
    el.classList.toggle('show', !!threat);
    el.textContent = threat ? `Opponent threatens: ${threat.san}` : '';
  }

  /** Readout above the graph: the touched move, or the current position. */
  _readPoint(at) {
    const rv = this.review;
    const out = this.$('.rv-read'), cur = this.$('.rv-cur');
    cur.style.display = 'none';
    if (!rv || !rv.points.length) { out.textContent = 'Make the first move'; return; }
    let p = rv.points[rv.points.length - 1];
    if (at != null) {
      for (const q of rv.points) if (Math.abs(q.ply / this.rvTotal - at) < Math.abs(p.ply / this.rvTotal - at)) p = q;
      cur.style.display = 'block';
      cur.style.left = `${(p.ply / this.rvTotal) * 100}%`;
    }
    const m = rv.moves.find((q) => q.ply === p.ply);
    out.innerHTML = `<b>${m ? `${moveNumber(m.ply)} ${esc(m.san)}${m.mark || ''}` : 'Position'}</b> · ${esc(formatEval(p.ev))} · White chances ${Math.round(p.win)}%`;
  }

  get diagOpen() { return this.$('.diag').classList.contains('open'); }

  _applySettings() {
    const s = this.s;
    for (const t of this.root.querySelectorAll('.tab')) { const on = t.dataset.tab === s.tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); }
    for (const p of this.root.querySelectorAll('.page')) p.classList.toggle('on', p.dataset.page === s.tab);
    this.$('.master').setAttribute('aria-checked', s.enabled);
    this.$('.fab').classList.toggle('off', !s.enabled);
    this.$('.master').classList.toggle('on', s.enabled);
    this.$('.panel').classList.toggle('open', s.panelOpen);
    this._updateMini();
    if (s.panelOpen) requestAnimationFrame(() => this._placePanel());
    for (const tg of this.root.querySelectorAll('.tg[data-k]')) {
      const k = tg.dataset.k;
      const on = k === 'pressure.enabled' ? s.pressure.enabled : !!s[k];
      tg.querySelector('.sw').classList.toggle('on', on);
      tg.setAttribute('aria-checked', on);
    }
    for (const c of this.root.querySelectorAll('.chip[data-pool]')) {
      const k = c.dataset.pool;
      c.classList.toggle('on', s.pool === k);
      c.innerHTML = POOLS.find((p) => p[0] === k)[1] + (k === 'auto' && s.pool === 'auto' ? `<span class="auto">${POOL_NAME[this.pool]}</span>` : '');
    }
    for (const c of this.root.querySelectorAll('.chip[data-rep]')) c.classList.toggle('on', s.repertoire[c.dataset.side].includes(c.dataset.rep));
    for (const side of ['w', 'b']) this.$(`.v-rep-${side}`).textContent = s.repertoire[side].length ? `selected: ${s.repertoire[side].length}` : '';
    for (const b of this.root.querySelectorAll('.rep-clear')) b.style.display = s.repertoire[b.dataset.side].length ? '' : 'none';
    const elo = s.elo[this.pool];
    const r = this.$('.elo-range');
    r.value = elo;
    r.style.setProperty('--p', `${((elo - UI_ELO_MIN) / (UI_ELO_MAX - UI_ELO_MIN)) * 100}%`);
    this.$('.elo').textContent = elo;
    this.$('.sub-pool').textContent = `chess.com rating · ${POOL_NAME[this.pool]}`;
    this.$('.adv').classList.toggle('open', s.advancedOpen);
    this.$('.r-thr').value = s.pressure.thresholdSec;
    this.$('.v-thr').textContent = `${Math.floor(s.pressure.thresholdSec / 60)}:${String(s.pressure.thresholdSec % 60).padStart(2, '0')}`;
    this.$('.r-drop').value = s.pressure.maxEloDrop;
    this.$('.v-drop').textContent = `−${s.pressure.maxEloDrop} Elo`;
    this.$('.r-book').value = s.bookMaxPlies;
    this.$('.v-book').textContent = `move ${Math.ceil(s.bookMaxPlies / 2)}`;
    const off = s.scaleOffset[this.pool];
    this.$('.r-off').value = off;
    this.$('.v-off').textContent = `${off > 0 ? '+' : ''}${off}`;
    this.$('.v-offpool').textContent = POOL_NAME[this.pool];
    const cal = LOW_MODEL_CALIBRATION;
    this.$('.n-cal').textContent =
      `Above ${ENGINE_ELO_MIN} Stockfish sets the strength itself (UCI_Elo, CCRL scale). Below that, WellChess uses its own model: ` +
      (cal.measured ? `calibrated with matches (${cal.source}).` : 'not calibrated yet.') +
      ' Scale offset converts a chess.com rating to the engine scale. Tune it with the Game Rating in chess.com Game Review.';
  }

  setDiag(diag) {
    this.diag = diag;
    diag.onChange(() => this._renderDiag());
    this._renderDiag();
  }

  _renderDiag() {
    if (!this.diag) return;
    const st = this.diag.nativeState;
    const ab = this.$('.t-adblock');
    ab.style.display = st ? '' : 'none';
    if (st) ab.querySelector('.sw').classList.toggle('on', !!st.adblock);
    if (!this.diagOpen) return;
    const lines = this.diag.lines();
    this.$('.diag-live').textContent = this.diag.live || '—';
    this.$('.diag-list').innerHTML = lines.length
      ? lines.map((l) => `<div class="dl${l.bad ? ' bad' : ''}"><span>${l.time}</span>${esc(l.text)}${l.detail ? `<em>${esc(l.detail)}</em>` : ''}</div>`).join('')
      : '<div class="dl">No events</div>';
  }

  setStatus(kind, text) {
    const i = this.$('.status i');
    i.className = kind;
    this.$('.st-text').textContent = text;
    this.$('.fab').classList.toggle('thinking', kind === 'busy');
  }

  /** r: analyze() result or null. info: {eff, think} even when r is null. */
  setResult(r, info) {
    this.lastResult = r;
    this._updateMini();
    const card = this.$('.card');
    const san = this.$('.san');
    const pill = this.$('.pill');
    const lines = this.$('.lines');
    const eff = info && info.eff;
    if (!r || !r.move) {
      this.$('.lbl-main').textContent = r && r.terminal ? 'Game over' : 'Hint';
      san.textContent = '—';
      san.className = 'san muted';
      lines.innerHTML = '';
    } else if (r.kind === 'own') {
      this.$('.lbl-main').textContent = r.repertoire ? `Your move · ${r.repertoire}` : r.fromBook ? 'Your move · opening book' : 'Your move';
      san.textContent = r.san.move;
      san.className = 'san';
      lines.innerHTML =
        (r.san.reply ? `<div class="line"><span class="dot r"></span>Opponent replies<b>${esc(r.san.reply)}</b></div>` : '') +
        (r.san.answer ? `<div class="line"><span class="dot a"></span>Then premove<b>${esc(r.san.answer)}</b></div>` : '');
    } else {
      this.$('.lbl-main').textContent = 'Opponent\'s move';
      san.textContent = r.san.move ? `${r.turn === 'b' ? '…' : ''}${r.san.move}` : '—';
      san.className = r.san.move ? 'san opp' : 'san muted';
      lines.innerHTML = r.san.reply ? `<div class="line"><span class="dot a"></span>Premove<b>${esc(r.san.reply)}</b></div>${premoveNote(r)}` : '';
    }
    card.style.display = '';
    if (r && r.eval) {
      pill.textContent = formatEval(r.eval);
      const whiteBetter = r.eval.mate != null ? r.eval.mate > 0 : r.eval.cp >= 0;
      pill.className = whiteBetter ? 'pill' : 'pill neg';
    }
    const effEl = this.$('.eff');
    if (eff) {
      const hot = eff.pressure > 0;
      effEl.className = hot ? 'eff hot' : 'eff';
      effEl.textContent = hot
        ? `⚡ Time pressure: strength −${eff.drop}, engine ${eff.engineElo}, thinks ${(info.think / 1000).toFixed(1)} s`
        : `Engine plays at ${eff.engineElo} · thinks ${(info.think / 1000).toFixed(1)} s`;
      this.$('.fab').classList.toggle('pressure', hot);
    }
    if (r && r.depth) {
      this.$('.f-depth').textContent = r.depth;
      this.$('.f-nps').textContent = Math.round((r.nps || 0) / 1000);
    }
    if (r && r.plan) this.$('.f-mode').textContent = r.repertoire ? 'opening' : r.fromBook ? 'book' : r.kind === 'own' ? MODE_NAME[r.plan.mode] : 'forecast';
  }
}
