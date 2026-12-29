import { PANEL_CSS } from './styles.js';
import { UI_ELO_MIN, UI_ELO_MAX, LOW_MODEL_CALIBRATION, ENGINE_ELO_MIN } from '../config/strength.js';
import { formatEval } from '../core/uci.js';
import { esc, hintCard, miniText, stripText, viewCard } from './card.js';
import { BOARD_CSS, MiniBoard } from './board.js';
import { REVIEW_CSS, REVIEW_HTML, ReviewPage } from './review.js';
import iconUrl from '../assets/icon-160.png';
import { nativeCmd } from '../diag.js';
import { platform } from '../native.js';
import { copyText } from './copy.js';
import { makeBackup, readBackup } from '../core/backup.js';
import { openingPreview, repertoireFor } from '../core/repertoire.js';

const POOLS = [['auto', 'Auto'], ['bullet', 'Bullet'], ['blitz', 'Blitz'], ['rapid', 'Rapid']];
const TABS = [['play', 'Play'], ['review', 'Review'], ['openings', 'Openings'], ['setup', 'Setup']];
const HINTS = [['arrow', 'Full move'], ['piece', 'Piece only'], ['tap', 'On tap']];
const HINT_NOTE = {
  arrow: 'The arrow appears by itself',
  piece: 'Shows which piece to move. Find the square yourself, or tap for the move',
  tap: 'Think first. Tap the label once for the piece, twice for the move',
};
const COLORS_UI = [['white', 'White'], ['mint', 'Mint'], ['violet', 'Violet']];
const SIZES_UI = [['slim', 'Slim'], ['normal', 'Normal'], ['bold', 'Bold']];
const SIDES = [['auto', 'Auto'], ['w', 'White'], ['b', 'Black']];
const RATES = POOLS.slice(1);
const POOL_NAME = { bullet: 'bullet', blitz: 'blitz', rapid: 'rapid' };
const MODE_NAME = { native: 'UCI_Elo', low: 'model', full: 'max', book: 'book', repertoire: 'opening' };

// Example for the arrow settings: a legal position in which all four arrows fit into the rows that .pv shows.
const EXAMPLE_FEN = 'r2qkb1r/ppp2ppp/3pbn2/4p3/2B1P3/1N3N2/PPPP1PPP/R1BQK2R w KQkq - 0 1';
const EXAMPLE = { move: 'c4e6', reply: 'f6h5', answer: 'f3g5', alt: 'b3a5' };
// Windows program only. By key position, so the keyboard layout does not matter.
const KEYS = [['KeyH', 'Alt+H', 'Hints on or off'], ['KeyW', 'Alt+W', 'Open or close this panel'], ['KeyS', 'Alt+S', 'Show a hidden hint'], ['KeyG', 'Alt+G', 'Hide the window from capture']];
const toggle = (key, title, sub) => `<div class="tg" data-k="${key}" role="switch" tabindex="0"><div><div class="title">${title}</div><div class="sub">${sub}</div></div><div class="sw"></div></div>`;

const SHEET_MAX_PX = 520;  // narrower screens get a sheet at the bottom instead of a floating panel
const DRAG_PX = 28;        // a shorter drag of the sheet snaps back

export class Panel {
  /**
   * on.side('w' | 'b' | null): the user named their colour for this game, or went back to detection.
   * on.pool('bullet' | 'blitz' | 'rapid' | null): the same for the format of this game.
   * on.reveal(): show more of a hidden hint. on.restore(backup): store a backup (core/backup.js) and start again.
   */
  constructor(settings, onChange, on) {
    this.s = settings;
    this.onChange = onChange;
    this.on = on;
    this.level = 2;
    this.coach = null;
    this.habit = null;
    this.game = null;
    this.view = null;
    this.side = null;
    this.pool = 'rapid'; // format of the game on the board
    this.rate = null;    // format whose rating is being edited, null = the one on the board
    this.full = false;   // phones: the whole sheet, or only the strip under the board
    this.floor = 0;      // lowest pixel of the board with the clock below it
    this.host = document.createElement('div');
    this.host.setAttribute('data-wellchess', 'panel');
    this.root = this.host.attachShadow({ mode: 'closed' });
    this.root.innerHTML = `<style>${PANEL_CSS}${BOARD_CSS}${REVIEW_CSS}</style>${this._html()}`;
    this.$ = (sel) => this.root.querySelector(sel);
    this.reviewPage = new ReviewPage(this.root, { onClear: () => this.onChange(this.s, 'clear-games') });
    this.exampleBoard = new MiniBoard(this.$('.pv'));
    this.exampleBoard.svg.setAttribute('viewBox', '0 2 8 4');
    this.openingBoard = new MiniBoard(this.$('.op-board'));
    this._bind();
    this._bindKeys();
    this._applySettings();
    this._openings();
    this._example();
  }

  attach() {
    if (this.host.isConnected) return;
    document.documentElement.appendChild(this.host);
    this._placeFab();
    this._placePanel();
  }

  _html() {
    const pc = platform() === 'windows';
    return `<div class="root">
  <button class="fab" aria-label="WellChess"><img src="${iconUrl}" alt=""><span class="badge">⚡</span></button>
  <div class="mini"></div>
  <div class="panel" role="dialog" aria-label="WellChess">
    <button class="grab" aria-label="Expand"><i></i></button>
    <div class="strip">
      <div class="s-main"><div class="s-row"><b class="s-san"></b><span class="s-chance"></span><span class="pill s-ev"></span></div><div class="s-line"></div></div>
      <button class="x s-x" aria-label="Close">×</button>
    </div>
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
        <div class="opening"></div>
        <div class="label lbl-main">Best move</div>
        <div class="main"><div class="san muted">—</div><div class="pill">0.0</div></div>
        <div class="lines"></div>
        <div class="threat-line"></div>
      </div>

      <div class="sec">
        <div class="title">Hint style</div>
        <div class="chips">${HINTS.map(([k, n]) => `<button class="chip" data-hint="${k}">${n}</button>`).join('')}</div>
        <div class="sub sub-hint"></div>
      </div>

      <div class="sec fold">
        <div class="fold-h" role="button" tabindex="0" aria-expanded="false"><div><div class="title">Strength and side</div><div class="sub v-game"></div></div><div class="elo">1200</div><span>›</span></div>
        <div class="fold-b">
        <div class="title">Your ratings</div>
        <div class="sub">One for each format. The right one is used by itself</div>
        <div class="chips">${RATES.map(([k, n]) => `<button class="chip" data-rate="${k}">${n}<span class="auto"></span></button>`).join('')}</div>
        <div class="step"><button class="stp" data-step="-50" aria-label="Minus 50">−</button>
          <input class="elo-range" type="range" aria-label="Rating" min="${UI_ELO_MIN}" max="${UI_ELO_MAX}" step="25">
          <button class="stp" data-step="50" aria-label="Plus 50">+</button></div>
        <div class="eff">—</div>
        <div class="title part">Format of this game</div>
        <div class="sub sub-pool"></div>
        <div class="chips">${POOLS.map(([k, n]) => `<button class="chip" data-pool="${k}">${n}</button>`).join('')}</div>
        <div class="title part">I play</div>
        <div class="sub sub-side"></div>
        <div class="chips">${SIDES.map(([k, n]) => `<button class="chip" data-myside="${k}">${n}</button>`).join('')}</div>
        <div class="tg part" data-k="pressure.enabled" role="switch" tabindex="0"><div><div class="title">Time pressure mode</div><div class="sub">Less time: weaker and faster, like a human</div></div><div class="sw"></div></div>
        </div>
      </div>

      <div class="sec pace"><div class="title">Time per move</div><div class="kv"><span>You</span><b class="pc-own"></b></div><div class="kv"><span>Opponent</span><b class="pc-opp"></b></div><div class="kv"><span>Your last move</span><b class="pc-last"></b></div></div>

      <div class="foot">
        <div class="stat"><b class="f-depth">—</b><span>depth</span></div>
        <div class="stat"><b class="f-nps">—</b><span>kN/s</span></div>
        <div class="stat"><b class="f-mode">—</b><span>mode</span></div>
      </div>
    </div>

    ${REVIEW_HTML}

    <div class="page" data-page="openings">
      <div class="sec op-view"><div class="op-board"></div><div class="op-text"><div class="title op-name"></div><div class="sub op-side"></div><div class="op-line"></div></div></div>
      ${[['w', 'As White'], ['b', 'As Black']].map(([side, label]) => `
      <div class="sec">
        <div class="row"><div class="title">${label}</div><div class="row"><span class="count v-rep-${side}"></span><button class="link rep-clear" data-side="${side}">Reset</button></div></div>
        <div class="chips wrap" data-reps="${side}">${repertoireFor(side).map((r) => `<button class="chip" data-rep="${r.id}" data-side="${side}">${esc(r.name)}</button>`).join('')}</div>
      </div>`).join('')}
      <div class="note">Hints follow the chosen line while your opponent stays in it. Pick several or none.</div>
      <div class="sec">
        <div class="tg" data-k="book" role="switch" tabindex="0"><div><div class="title">Opening book</div><div class="sub">Theory for the first moves. Lower ratings leave it earlier</div></div><div class="sw"></div></div>
        <div class="kv"><span>Book ends at</span><b class="v-book"></b></div>
        <input class="r-book" type="range" aria-label="Book limit" min="2" max="30" step="1">
      </div>
    </div>

    <div class="page" data-page="setup">
      <div class="group">Board</div>
      <div class="sec">
        <div class="pv" aria-hidden="true"></div>
        <div class="chips">${COLORS_UI.map(([k, n]) => `<button class="chip" data-acolor="${k}">${n}</button>`).join('')}</div>
        <div class="chips">${SIZES_UI.map(([k, n]) => `<button class="chip" data-asize="${k}">${n}</button>`).join('')}</div>
        ${toggle('showArrows', 'Arrows', 'The bright arrow is your move')}
        ${toggle('predict', 'Opponent\'s move and premove', 'Rose: expected reply. Blue: premove. Amber: risky premove')}
        ${toggle('altArrow', 'Alternative move', 'Thin faint arrow: a second good move')}
        ${toggle('threats', 'Opponent\'s threats', 'Thin arrow and a ring on the square they are aiming at')}
        ${toggle('marks', 'Last move rating', '!!, ?!, ? and ?? badges, for both sides')}
        ${toggle('showEvalBar', 'Evaluation bar', 'At the edge of the board')}
      </div>
      <div class="group">Hints</div>
      <div class="sec">
        ${toggle('instant', 'Instant arrows', 'Your move in about 0.1 s, for bullet and blitz. Off: the engine thinks longer, by your clock')}
        ${toggle('why', 'Reasons and alternatives', 'Why the move is good and what else is possible')}
      </div>
      <div class="group">${pc ? 'Sound' : 'Sound and vibration'}</div>
      <div class="sec">
        ${toggle('voice', 'Voice', 'Says your move aloud')}
        ${pc ? '' : toggle('haptic', 'Vibration', 'When the hint is ready')}
      </div>
      ${pc ? `<div class="group">Keyboard</div>
      <div class="sec">${[...KEYS, ['', 'F11', 'Full screen']].map(([, k, text]) => `<div class="kv"><span>${text}</span><b>${k}</b></div>`).join('')}</div>` : ''}
      <div class="group">Advanced</div>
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

      <div class="sec adv bk">
        <div class="adv-h bk-h"><div class="title">Backup</div><span>›</span></div>
        <div class="adv-b">
          <div class="sub">Settings and games as text${pc ? ', also from the iPhone app. Paste it below to move everything here' : '. Keep it in Notes: a new installation starts empty'}</div>
          <div class="diag-btns"><button class="chip bk-copy">Copy my data</button></div>
          <textarea class="bk-text" rows="3" aria-label="Backup text" placeholder="Paste a backup here to restore it"></textarea>
          <div class="sub bk-note"></div>
          <div class="diag-btns"><button class="chip bk-restore" disabled>Restore</button></div>
        </div>
      </div>

      <div class="sec adv diag">
        <div class="adv-h diag-h"><div class="title">Diagnostics</div><span>›</span></div>
        <div class="adv-b">
          <div class="tg t-adblock" role="switch" tabindex="0"><div><div class="title">Block ads</div><div class="sub">${pc ? 'Removes ad frames and saves memory' : 'Saves memory: without it iOS may unload the bots page'}</div></div><div class="sw"></div></div>
          <div class="tg t-ghost" role="switch" tabindex="0"><div><div class="title">Hide from capture</div><div class="sub">${pc ? 'OBS, Game Bar and Teams record the desktop without this window' : 'Screen recording, screenshots and mirroring save the app blank'}</div></div><div class="sw"></div></div>
          <div class="sub t-ghost-note"></div>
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

    for (const x of this.root.querySelectorAll('.x')) x.addEventListener('click', () => { this.full = false; this._set('panelOpen', false); });
    this._bindSheet();
    this.$('.master').addEventListener('click', () => this._set('enabled', !this.s.enabled));
    this.$('.t-adblock').addEventListener('click', () => {
      const st = this.diag && this.diag.nativeState;
      if (st) nativeCmd('adblock', { on: !st.adblock });
    });
    this.$('.t-ghost').addEventListener('click', () => this._toggleGhost());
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
    for (const h of this.root.querySelectorAll('.fold-h')) {
      h.addEventListener('click', () => { h.setAttribute('aria-expanded', h.parentElement.classList.toggle('open')); this._placePanel(); });
      h.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); h.click(); } });
    }
    for (const t of this.root.querySelectorAll('.tab')) {
      t.addEventListener('click', () => { if (t.dataset.tab === 'openings') this._openings(); this._set('tab', t.dataset.tab); this.$('.body').scrollTop = 0; });
    }
    for (const c of this.root.querySelectorAll('.chip[data-myside]')) {
      c.addEventListener('click', () => this.on.side(c.dataset.myside === 'auto' ? null : c.dataset.myside));
    }
    for (const c of this.root.querySelectorAll('.chip[data-hint]')) c.addEventListener('click', () => this._set('hint', c.dataset.hint));
    for (const c of this.root.querySelectorAll('.chip[data-acolor]')) c.addEventListener('click', () => this._set('arrowColor', c.dataset.acolor));
    for (const c of this.root.querySelectorAll('.chip[data-asize]')) c.addEventListener('click', () => this._set('arrowSize', c.dataset.asize));
    this.$('.mini').addEventListener('click', () => { if (this._canReveal()) this.on.reveal(); });
    this.$('.lines').addEventListener('click', (e) => { if (e.target.closest('[data-reveal]')) this.on.reveal(); else if (e.target.closest('[data-more]')) this._set('details', !this.s.details); else if (e.target.closest('[data-review]')) { this.reviewPage.open(null); this._set('tab', 'review'); this.$('.body').scrollTop = 0; } });
    for (const b of this.root.querySelectorAll('.stp')) {
      b.addEventListener('click', () => {
        const k = this.rate || this.pool;
        this.s.elo[k] = Math.min(UI_ELO_MAX, Math.max(UI_ELO_MIN, this.s.elo[k] + +b.dataset.step));
        this._changed('elo');
      });
    }
    for (const b of this.root.querySelectorAll('.rep-clear')) {
      b.addEventListener('click', () => { this.s.repertoire[b.dataset.side] = []; this._openings(); this._changed('repertoire'); });
    }
    for (const c of this.root.querySelectorAll('.chip[data-pool]')) c.addEventListener('click', () => this.on.pool(c.dataset.pool === 'auto' ? null : c.dataset.pool));
    for (const c of this.root.querySelectorAll('.chip[data-rate]')) c.addEventListener('click', () => { this.rate = c.dataset.rate; this._applySettings(); });
    for (const c of this.root.querySelectorAll('.chip[data-rep]')) {
      c.addEventListener('click', () => {
        const ids = this.s.repertoire[c.dataset.side];
        const i = ids.indexOf(c.dataset.rep);
        if (i >= 0) ids.splice(i, 1); else ids.push(c.dataset.rep);
        this._showOpening(c.dataset.rep);
        this._changed('repertoire');
      });
    }
    this.$('.elo-range').addEventListener('input', (e) => { this.s.elo[this.rate || this.pool] = +e.target.value; this._changed('elo', true); });
    this.$('.elo-range').addEventListener('change', () => this._changed('elo'));
    this.$('.adv:not(.diag) .adv-h').addEventListener('click', () => this._set('advancedOpen', !this.s.advancedOpen));
    this._bindBackup();
    this.$('.diag-h').addEventListener('click', () => { this.$('.diag').classList.toggle('open'); this._renderDiag(); this._placePanel(); });
    this.$('.d-reload').addEventListener('click', () => { if (!nativeCmd('reload')) location.reload(); });
    this.$('.d-clear').addEventListener('click', () => this.diag && this.diag.clear());
    this.$('.r-thr').addEventListener('input', (e) => { this.s.pressure.thresholdSec = +e.target.value; this._changed('pressure', true); });
    this.$('.r-drop').addEventListener('input', (e) => { this.s.pressure.maxEloDrop = +e.target.value; this._changed('pressure', true); });
    this.$('.r-off').addEventListener('input', (e) => { this.s.scaleOffset[this.pool] = +e.target.value; this._changed('offset', true); });
    this.$('.r-book').addEventListener('input', (e) => { this.s.bookMaxPlies = +e.target.value; this._changed('book', true); });
    for (const r of ['.r-thr', '.r-drop', '.r-off', '.r-book']) this.$(r).addEventListener('change', () => this._changed('pressure'));
    window.addEventListener('resize', () => { this._placeFab(); this._placePanel(); });
  }

  _bindKeys() {
    if (platform() !== 'windows') return;
    window.addEventListener('keydown', (e) => {
      if (!e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || e.repeat || !KEYS.some(([code]) => code === e.code)) return;
      e.preventDefault();
      e.stopPropagation();
      this.hotkey(e.code);
    }, true);
  }

  /** The same keys from elsewhere: in the surface window the page has the focus, not the panel. */
  hotkey(code) {
    if (code === 'KeyH') this._set('enabled', !this.s.enabled);
    else if (code === 'KeyW') this._set('panelOpen', !this.s.panelOpen);
    else if (code === 'KeyG') this._toggleGhost();
    else if (this._canReveal()) this.on.reveal();
  }

  /** Capture hiding lives in the app around the page, not in the settings: the page cannot read it back. */
  _toggleGhost() {
    const st = this.diag && this.diag.nativeState;
    if (!st || st.ghostAvailable === false) return;
    nativeCmd('ghost', { on: !st.ghost });
  }

  _set(k, v) { this.s[k] = v; this._changed(k); }

  /** live=true while a slider is moving: redraw only, analysis restarts on release. */
  _changed(reason, live = false) {
    this._applySettings();
    this.onChange(this.s, reason, live);
    this._example(); // after onChange, which sets the colour and the width
  }

  /** The example board of the arrow settings. */
  _example() {
    const { arrowColor, arrowSize, showArrows, predict, altArrow } = this.s;
    const key = [arrowColor, arrowSize, showArrows, predict, altArrow].join();
    if (key === this.exampleKey) return;
    this.exampleKey = key;
    const arrows = [{ uci: EXAMPLE.move, kind: 'move', label: predict ? '1' : null }];
    if (predict) arrows.push({ uci: EXAMPLE.reply, kind: 'reply', label: '2' }, { uci: EXAMPLE.answer, kind: 'answer', label: '3' });
    if (altArrow) arrows.push({ uci: EXAMPLE.alt, kind: 'alt', label: null });
    this.exampleBoard.set({ fen: EXAMPLE_FEN, arrows: showArrows ? arrows : [] });
  }

  /** Chosen openings first. Only when the tab opens or a side is reset, so that nothing moves under the finger. */
  _openings() {
    const chosen = this.s.repertoire;
    for (const side of ['w', 'b']) {
      const box = this.$(`[data-reps="${side}"]`), all = repertoireFor(side).map((r) => r.id);
      for (const id of [...all.filter((x) => chosen[side].includes(x)), ...all.filter((x) => !chosen[side].includes(x))]) box.appendChild(box.querySelector(`[data-rep="${id}"]`));
    }
    this._showOpening(chosen.w[0] || chosen.b[0] || repertoireFor('w')[0].id);
  }

  _showOpening(id) {
    const o = openingPreview(id);
    this.openingBoard.set({ fen: o.fen, flipped: o.side === 'b', last: o.last });
    this.$('.op-name').textContent = o.name;
    this.$('.op-side').textContent = o.side === 'b' ? 'For Black' : 'For White';
    this.$('.op-line').textContent = o.text;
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
    const mini = this.$('.mini');
    const html = this.s.enabled && !this.s.panelOpen
      ? miniText(this.lastResult, { level: this.level, coach: this.coach, predict: this.s.predict, view: this.view }) : '';
    mini.classList.toggle('show', !!html);
    mini.classList.toggle('ask', !!html && this._canReveal());
    mini.innerHTML = html;
  }

  /** The sheet follows the finger: up opens it, down folds it to the strip, down once more closes it. A tap on the strip reveals a hidden hint or opens the sheet. */
  _bindSheet() {
    const panel = this.$('.panel');
    let drag = null, dragged = false;
    for (const el of [this.$('.grab'), this.$('.strip'), this.$('.head')]) {
      el.addEventListener('pointerdown', (e) => { dragged = false; if (panel.classList.contains('sheet') && !e.target.closest('.x, .master')) drag = { y: e.clientY, dy: 0 }; });
    }
    window.addEventListener('pointermove', (e) => {
      if (!drag) return;
      drag.dy = e.clientY - drag.y;
      if (Math.abs(drag.dy) > 6) dragged = true;
      if (dragged) panel.style.transform = `translateY(${Math.max(drag.dy, this.full ? 0 : -40)}px)`;
    });
    const end = (snap) => {
      if (!drag) return;
      const { dy } = drag;
      drag = null;
      panel.style.transform = '';
      if (!snap) return;
      if (dy < -DRAG_PX) this._setFull(true);
      else if (dy > DRAG_PX && this.full) this._setFull(false);
      else if (dy > DRAG_PX) this._set('panelOpen', false);
    };
    window.addEventListener('pointerup', () => end(true));
    window.addEventListener('pointercancel', () => end(false));
    this.$('.grab').addEventListener('click', () => { if (!dragged) this._setFull(!this.full); });
    this.$('.s-main').addEventListener('click', () => { if (dragged) return; if (this._canReveal()) this.on.reveal(); else this._setFull(true); });
  }

  _setFull(full) {
    this.full = full;
    this._placePanel();
    if (full) this.$('.body').scrollTop = 0;
  }

  /** y: lowest pixel of the board and the clock below it. Called on every tick. */
  setFloor(y) {
    if (Math.abs(this.floor - y) < 1) return;
    this.floor = y;
    if (this.s.panelOpen) this._placePanel();
  }

  _updateStrip() {
    const t = stripText(this.lastResult, { level: this.level, coach: this.coach, side: this.side, predict: this.s.predict, view: this.view, habit: this.habit, game: this.game, pending: this.pending });
    const on = this.s.enabled && !!t.san;
    const san = this.$('.s-san'), ev = this.$('.s-ev');
    san.textContent = on ? t.san : this.statusText || '';
    san.className = `s-san ${on ? t.cls : 'soft'}`;
    this.$('.s-chance').textContent = on && t.chance != null ? `${t.chance}%` : '';
    ev.style.display = on && t.ev ? '' : 'none';
    if (t.ev) { ev.textContent = formatEval(t.ev); ev.classList.toggle('neg', (t.ev.mate != null ? t.ev.mate : t.ev.cp) < 0); }
    this.$('.s-line').innerHTML = on ? t.line : '';
  }

  _canReveal() {
    const r = this.lastResult;
    return !!(!this.view && r && r.move && this.level < 2 && (r.kind === 'own' || r.san.reply));
  }

  _placePanel() {
    const panel = this.$('.panel');
    const vw = window.innerWidth, vh = window.innerHeight;
    const sheet = vw < SHEET_MAX_PX, strip = sheet && !this.full;
    panel.classList.toggle('sheet', sheet);
    panel.classList.toggle('folded', strip);
    this.$('.root').classList.toggle('has-sheet', sheet && this.s.panelOpen);
    this.$('.grab').setAttribute('aria-label', strip ? 'Expand' : 'Collapse');
    if (strip) {
      panel.classList.remove('thin');
      panel.classList.toggle('thin', vh - panel.offsetHeight < this.floor); // no room for the second line under the clock
    }
    if (sheet) return;
    const f = this.$('.fab').getBoundingClientRect();
    const w = panel.offsetWidth, h = panel.offsetHeight;
    let x = f.left + f.width / 2 > vw / 2 ? f.left - w - 12 : f.right + 12;
    x = Math.min(Math.max(10, x), vw - w - 10);
    const y = Math.max(6, Math.min(f.top + f.height - h, vh - h - 10));
    panel.style.left = `${x}px`;
    panel.style.top = `${y}px`;
  }

  /** Format of the game and where it comes from: 'manual' | 'clock' | 'none' (no starting clock seen). */
  setPool(pool, from) {
    if (this.pool === pool && this.poolFrom === from) return; // called on every tick
    if (this.pool !== pool) this.rate = null;
    this.pool = pool;
    this.poolFrom = from;
    this._applySettings();
  }

  /** Colour in use, and whether it was chosen by hand or is still only a guess. Called on every tick. */
  setSide(manual, side, guess = false) {
    const key = `${manual}|${side}|${guess}`;
    if (key === this.sideKey) return;
    this.sideKey = key;
    this.side = side;
    this._gameLine();
    this._renderCard();
    for (const c of this.root.querySelectorAll('.chip[data-myside]')) c.classList.toggle('on', c.dataset.myside === (manual || 'auto'));
    this.reviewPage.setSide(side);
    const name = side === 'b' ? 'Black' : 'White';
    this.$('.sub-side').textContent = manual ? 'Set manually until the game ends'
      : !side ? 'Detected from the board'
      : guess ? `Assuming ${name} for now. The running clock will confirm it` : `Detected: ${name}`;
  }

  /** Name of the opening on the board, or null. */
  setOpening(name) {
    if (this.openingName === name) return;
    this.openingName = name;
    this.$('.opening').textContent = name || '';
  }

  /** Current game for the review (core/moments.js) or null. */
  setGame(game) {
    this.game = game;
    this.reviewPage.setGame(game);
    if (this.lastResult && this.lastResult.terminal) this._renderCard();
  }

  _bindBackup() {
    const text = this.$('.bk-text'), note = this.$('.bk-note'), copy = this.$('.bk-copy'), restore = this.$('.bk-restore');
    let sure = false;
    this.$('.bk-h').addEventListener('click', () => { this.$('.bk').classList.toggle('open'); this._placePanel(); });
    copy.addEventListener('click', async () => {
      const data = { settings: this.s, games: this.reviewPage.games };
      const ok = await copyText(makeBackup(data, new Date().toISOString()), this.$('.root'));
      copy.textContent = ok ? 'Copied' : 'Copy failed';
      setTimeout(() => { copy.textContent = 'Copy my data'; }, 1600);
    });
    for (const type of ['keydown', 'keyup', 'keypress']) text.addEventListener(type, (e) => e.stopPropagation()); // the site has its own shortcuts
    text.addEventListener('input', () => {
      const b = readBackup(text.value);
      sure = false;
      restore.textContent = 'Restore';
      restore.disabled = !b;
      note.textContent = !text.value.trim() ? '' : b ? `Backup${b.date ? ` of ${b.date}` : ''}. Games: ${b.games.length}` : 'This is not a WellChess backup';
    });
    restore.addEventListener('click', () => {
      if (!sure) { sure = true; restore.textContent = 'Replace the settings?'; return; }
      this.on.restore(readBackup(text.value));
    });
  }

  /** games: journal entries, newest first. */
  setGames(games) { this.reviewPage.setGames(games); }

  /** p: paceOf() result; hidden until both players have a measured move. */
  setPace(p) {
    const show = p.own != null && p.opp != null;
    this.$('.pace').style.display = show ? '' : 'none';
    if (!show) return;
    for (const [cls, v] of [['own', p.own], ['opp', p.opp], ['last', p.last]]) this.$(`.pc-${cls}`).textContent = `${v < 10 ? v.toFixed(1) : Math.round(v)} s`;
  }

  /** habit: habitAt() of core/explorer.js for the position on the board. */
  setHabit(habit) {
    if (this.habit === habit) return;
    this.habit = habit;
    this._renderCard();
  }

  /** threat: {san} or null. */
  setThreat(threat) {
    const el = this.$('.threat-line');
    el.classList.toggle('show', !!threat);
    el.textContent = threat ? `Opponent threatens: ${threat.san}` : '';
  }

  get diagOpen() { return this.$('.diag').classList.contains('open'); }

  _applySettings() {
    const s = this.s;
    for (const t of this.root.querySelectorAll('.tab')) { const on = t.dataset.tab === s.tab; t.classList.toggle('on', on); t.setAttribute('aria-selected', on); }
    for (const p of this.root.querySelectorAll('.page')) p.classList.toggle('on', p.dataset.page === s.tab);
    // The board of these pages needs more room than the page behind the sheet.
    this.$('.panel').classList.toggle('tall', s.tab === 'review' || s.tab === 'openings');
    this.$('.master').setAttribute('aria-checked', s.enabled);
    this.$('.fab').classList.toggle('off', !s.enabled);
    this.$('.master').classList.toggle('on', s.enabled);
    this.$('.panel').classList.toggle('open', s.panelOpen);
    this._renderCard();
    this.$('.root').classList.toggle('has-sheet', s.panelOpen && window.innerWidth < SHEET_MAX_PX);
    if (s.panelOpen && this.host.isConnected) this._placePanel();
    for (const tg of this.root.querySelectorAll('.tg[data-k]')) {
      const k = tg.dataset.k;
      const on = k === 'pressure.enabled' ? s.pressure.enabled : !!s[k];
      tg.querySelector('.sw').classList.toggle('on', on);
      tg.setAttribute('aria-checked', on);
    }
    for (const c of this.root.querySelectorAll('.chip[data-pool]')) {
      const k = c.dataset.pool;
      c.classList.toggle('on', k === (this.poolFrom === 'manual' ? this.pool : 'auto'));
    }
    this.$('.sub-pool').textContent = this.poolFrom === 'manual' ? 'Set manually until the game ends'
      : this.poolFrom === 'clock' ? `Detected by the starting clock: ${POOL_NAME[this.pool]}` : 'No starting clock seen, so rapid is used';
    const rate = this.rate || this.pool;
    for (const c of this.root.querySelectorAll('.chip[data-rate]')) {
      c.classList.toggle('on', c.dataset.rate === rate);
      c.querySelector('.auto').textContent = s.elo[c.dataset.rate];
    }
    for (const c of this.root.querySelectorAll('.chip[data-hint]')) c.classList.toggle('on', c.dataset.hint === s.hint);
    for (const c of this.root.querySelectorAll('.chip[data-acolor]')) c.classList.toggle('on', c.dataset.acolor === s.arrowColor);
    for (const c of this.root.querySelectorAll('.chip[data-asize]')) c.classList.toggle('on', c.dataset.asize === s.arrowSize);
    this.$('.sub-hint').textContent = HINT_NOTE[s.hint];
    for (const c of this.root.querySelectorAll('.chip[data-rep]')) c.classList.toggle('on', s.repertoire[c.dataset.side].includes(c.dataset.rep));
    for (const side of ['w', 'b']) this.$(`.v-rep-${side}`).textContent = s.repertoire[side].length ? `selected: ${s.repertoire[side].length}` : '';
    for (const b of this.root.querySelectorAll('.rep-clear')) b.style.display = s.repertoire[b.dataset.side].length ? '' : 'none';
    const elo = s.elo[rate];
    const r = this.$('.elo-range');
    r.value = elo;
    r.style.setProperty('--p', `${((elo - UI_ELO_MIN) / (UI_ELO_MAX - UI_ELO_MIN)) * 100}%`);
    this.$('.elo').textContent = s.elo[this.pool];
    this._gameLine();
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

  /** Everything of the folded section in one line. */
  _gameLine() {
    const eff = this.eff, hot = eff && eff.pressure > 0;
    this.$('.v-game').textContent = `chess.com ${POOL_NAME[this.pool]}${this.side ? ` · ${this.side === 'b' ? 'Black' : 'White'}` : ''}${hot ? ` · ⚡ −${eff.drop} time pressure` : ''}`;
    this.$('.v-game').classList.toggle('hot', !!hot);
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
    this._renderGhost(st);
    if (!this.diagOpen) return;
    const lines = this.diag.lines();
    this.$('.diag-live').textContent = this.diag.live || '—';
    this.$('.diag-list').innerHTML = lines.length
      ? lines.map((l) => `<div class="dl${l.bad ? ' bad' : ''}"><span>${l.time}</span>${esc(l.text)}${l.detail ? `<em>${esc(l.detail)}</em>` : ''}</div>`).join('')
      : '<div class="dl">No events</div>';
  }

  /** The switch follows the app, which owns the window; the note says what a recording would hold right now. */
  _renderGhost(st) {
    const tg = this.$('.t-ghost'), note = this.$('.t-ghost-note');
    tg.style.display = st ? '' : 'none';
    note.style.display = 'none';
    note.textContent = '';
    if (!st) return;
    const on = !!st.ghost, off = st.ghostAvailable === false;
    tg.querySelector('.sw').classList.toggle('on', on && !off);
    tg.style.opacity = off ? '0.5' : '';
    if (off) {
      note.textContent = platform() === 'windows'
        ? 'Needs Windows 10 version 2004 or later.'
        : 'This iOS version does not allow it. The app is in every recording.';
      note.style.display = '';
      return;
    }
    if (st.capture) {
      note.textContent = on ? 'Recording or mirroring is running; the app is not in it.' : 'Recording or mirroring is running; the app is in it.';
      note.style.display = '';
    }
  }

  setStatus(kind, text) {
    const i = this.$('.status i');
    i.className = kind;
    this.$('.st-text').textContent = text;
    if (this.statusText !== text) { this.statusText = text; this._updateStrip(); }
    this.$('.strip').classList.toggle('busy', kind === 'busy');
    this.$('.fab').classList.toggle('thinking', kind === 'busy');
  }

  /** How much of the hint is shown: 0 nothing, 1 the piece, 2 the move. coach: {reasons, piece, from} or null. */
  setCoach(level, coach) {
    if (this.level === level && this.coach === coach) return;
    this.level = level;
    this.coach = coach;
    this._renderCard();
  }

  /** view: the earlier position on the board (positionView() of core/moments.js), or null for the live game. */
  setView(view) {
    if (this.view === view) return;
    this.view = view;
    this._renderCard();
  }

  _renderCard() {
    this._updateMini();
    this._updateStrip();
    const r = this.lastResult;
    const c = this.view ? viewCard(this.view, this.side)
      : hintCard(r, { level: this.level, coach: this.coach, side: this.side, showWhy: this.s.why, habit: this.habit, game: this.game, more: this.s.details, pending: this.s.enabled ? this.pending : null });
    this.$('.lbl-main').innerHTML = c.label;
    const san = this.$('.san');
    san.textContent = c.san;
    san.className = `san ${c.cls}`;
    this.$('.lines').innerHTML = c.body;
    const pill = this.$('.card .pill');
    pill.style.display = c.ev ? '' : 'none';
    if (c.ev) {
      pill.textContent = c.pill || formatEval(c.ev);
      pill.className = (c.ev.mate != null ? c.ev.mate > 0 : c.ev.cp >= 0) ? 'pill' : 'pill neg';
    }
  }

  /** r: analyze() result or null. info: {eff, think} even when r is null, then with pending (see hintCard). */
  setResult(r, info) {
    this.lastResult = r;
    this.pending = (!r && info && info.pending) || null;
    this._renderCard();
    const eff = info && info.eff;
    this.eff = eff;
    this._gameLine();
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
