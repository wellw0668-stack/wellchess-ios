import { MiniBoard } from './board.js';
import { esc, markClass, viewBody } from './card.js';
import { averageAccuracy } from '../core/games.js';
import { positionView, unpackGame, viewArrows, viewMark, eachGame, costliest, topMoments } from '../core/moments.js';
import { terminalEval, moveNumber } from '../core/review.js';
import { buildPgn, resultOf } from '../core/pgn.js';
import { formatEval } from '../core/uci.js';
import { PHASES, factsOf, insights } from '../core/insights.js';
import { copyText } from './copy.js';
import { EXPLORER_CSS, EXPLORER_HTML, Explorer } from './explorer.js';

const GRADES = [['brilliant', 'Brilliant', '!!'], ['best', 'Best', '★'], ['excellent', 'Excellent', '✓'], ['good', 'Good', '·'], ['inaccuracy', 'Inaccuracy', '?!'], ['mistake', 'Mistake', '?'], ['blunder', 'Blunder', '??']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const two = (n) => String(n).padStart(2, '0');
const when = (id) => { const d = new Date(id); return `${d.getDate()} ${MONTHS[d.getMonth()]} ${two(d.getHours())}:${two(d.getMinutes())}`; };

const SWIPE_PX = 30;
const DOT_PX = 22;       // a tap this close to a dot of the graph opens its move
const MOMENTS_SHOWN = 4;
const GAMES_SHOWN = 3;
const MIN_INSIGHT_GAMES = 2;
const MIN_PATTERN = 4; // fewer mistakes than this say nothing about a weak phase

const bar = (label, value, note) => `<div class="in-row"><span>${esc(label)}${note ? `<small>${esc(note)}</small>` : ''}</span><i><u style="width:${value == null ? 0 : value.toFixed(1)}%"></u></i><b>${value == null ? '—' : `${value.toFixed(0)}%`}</b></div>`;

function insightsHtml(d) {
  const vals = d.trend.map((t) => t.own);
  const lo = Math.max(0, Math.floor((Math.min(...vals) - 5) / 10) * 10);
  const x = (i) => (vals.length < 2 ? 50 : 3 + (i / (vals.length - 1)) * 94), y = (v) => 100 - ((v - lo) / (100 - lo)) * 100;
  const worst = PHASES.map(([k, n]) => [n, d.phases[k].mistakes]).sort((a, b) => b[1] - a[1])[0];
  return `<div class="in-t">Accuracy by game</div>
    <div class="in-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="Accuracy of the last ${vals.length} games"><line x1="0" x2="100" y1="50" y2="50" class="mid"/><polyline points="${vals.map((v, i) => `${x(i).toFixed(2)},${y(v).toFixed(2)}`).join(' ')}"/></svg>
      ${vals.map((v, i) => `<em${d.trend[i].spar ? ' class="sp"' : ''} style="left:${x(i)}%;top:${y(v)}%"></em>`).join('')}<span class="hi">100%</span><span class="lo">${lo}%</span></div>
    <div class="ticks"><span>${when(d.trend[0].id)}${d.trend.some((t) => t.spar) ? ' · hollow: practice' : ''}</span><span>last: ${vals[vals.length - 1].toFixed(1)}%</span></div>
    <div class="in-t">Accuracy by phase</div>${PHASES.map(([k, n]) => bar(n, d.phases[k].accuracy, d.phases[k].mistakes ? `mistakes: ${d.phases[k].mistakes}` : '')).join('')}
    ${d.mistakes >= MIN_PATTERN && worst[1] * 2 > d.mistakes ? `<div class="in-say">Most mistakes come in the ${worst[0].toLowerCase()}: ${worst[1]} of ${d.mistakes}</div>` : ''}
    <div class="in-t">Accuracy by colour</div>${bar('White', d.sides.w.accuracy, `games: ${d.sides.w.games}`)}${bar('Black', d.sides.b.accuracy, `games: ${d.sides.b.games}`)}
    ${d.openings.length ? `<div class="in-t">Openings you play</div>${d.openings.map((o) => bar(o.name, o.accuracy, `games: ${o.games}`)).join('')}` : ''}
    ${d.missed.length ? `<div class="in-t">What the better moves had in common</div><div class="alts in-miss">${d.missed.map((m) => `<b>${esc(m.name)}</b><em>${m.count}</em>`).join('')}</div>` : ''}`;
}

export const REVIEW_HTML = `<div class="page" data-page="review">
  <button class="chip rv-back">Back to the current game</button>
  <div class="sec rv-sum">
    <div class="rv-sides">${[['w', 'White'], ['b', 'Black']].map(([side, label]) => `
      <div><div class="title rv-name-${side}">${label}</div><div class="rv-acc rv-acc-${side}">—</div><div class="sub">accuracy</div></div>`).join('')}</div>
    <div class="kv rv-mine"><span>Your mistakes</span><b class="rv-n"></b></div>
    <button class="line mom rv-worst"></button>
  </div>
  <div class="sec rv-flow">
    <div class="row"><div class="title rv-title">Game flow</div><div class="sub rv-note"></div></div>
    <div class="sub rv-open"></div>
    <div class="rv-read"></div>
    <div class="rv-plot"><svg viewBox="0 0 100 100" preserveAspectRatio="none" role="img" aria-label="White winning chances by move"></svg><div class="rv-dots"></div><i class="rv-cur"></i></div>
    <div class="ticks"><span>start</span><span class="rv-last"></span></div>
    <button class="chip rv-show">Show on a board</button>
  </div>
  <div class="rv-viewer">
    <div class="rv-board"></div>
    <div class="rv-nav"><button class="chip" data-go="start" aria-label="Start">⏮\uFE0E</button><button class="chip" data-go="-1" aria-label="Previous move">◀\uFE0E</button><button class="chip" data-go="1" aria-label="Next move">▶\uFE0E</button><button class="chip" data-go="key">Next key moment</button></div>
    <div class="sec rv-at"></div>
  </div>
  <div class="sec"><div class="row"><div class="title">Key moments</div><div class="chips rv-who"><button class="chip" data-who="all">Both</button><button class="chip" data-who="mine">Only mine</button></div></div><div class="rv-list"></div><button class="more rv-all"></button></div>
  <div class="sec fold"><div class="fold-h" role="button" tabindex="0" aria-expanded="false"><div class="title">Move quality</div><span>›</span></div><div class="fold-b rv-grades"></div></div>
  <div class="diag-btns share"><button class="chip b-pgn">Copy game as PGN</button></div>
  <div class="sec in-sec"><div class="adv-h in-h"><div class="title">My progress</div><span>›</span></div><div class="in-body"></div></div>
  ${EXPLORER_HTML}
  <div class="sec"><div class="row"><div class="title">My games</div><div class="row"><span class="count gm-avg"></span><button class="link gm-clear">Clear</button></div></div><div class="gm-list"></div><button class="more gm-all"></button></div>
  <div class="note">!! is the engine's choice that gives up material and keeps the game. Accuracy uses the lichess formulas, so it differs from chess.com Game Review.</div>
</div>`;

/** Review tab: the current game or one from the journal, with a board to step through. */
export class ReviewPage {
  /** onClear(): empty the journal. */
  constructor(root, { onClear }) {
    this.root = root;
    this.$ = (sel) => root.querySelector(sel);
    this.live = null;     // current game (core/moments.js) or null
    this.archive = null;  // opened journal game or null
    this.games = [];
    this.ply = null;      // position on the board, null while the board is closed
    this.side = null;
    this.onlyMine = false; // key moments of the user only
    this.board = new MiniBoard(this.$('.rv-board'));
    this.explorer = new Explorer(root);
    this.$('.rv-who').addEventListener('click', (e) => { const b = e.target.closest('[data-who]'); if (b) { this.onlyMine = b.dataset.who === 'mine'; this._moments(); } });
    this._swipe(this.$('.rv-board'));
    this.$('.rv-all').addEventListener('click', () => { this.allMoments = !this.allMoments; this._moments(); });
    this.$('.gm-all').addEventListener('click', () => { this.allGames = !this.allGames; this._journal(); });
    this.$('.rv-worst').addEventListener('click', (e) => this._open(+e.currentTarget.dataset.ply));
    this.$('.rv-back').addEventListener('click', () => this.open(null));
    this.$('.rv-show').addEventListener('click', () => this._go(this.game && this.ply == null ? this._firstMoment() : null));
    this.$('.rv-list').addEventListener('click', (e) => { const row = e.target.closest('[data-ply]'); if (row) this._open(+row.dataset.ply); });
    this.$('.rv-nav').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) this._nav(b.dataset.go); });
    this.$('.b-pgn').addEventListener('click', () => this._copyPgn());
    this.$('.gm-clear').addEventListener('click', onClear);
    this.$('.gm-list').addEventListener('click', (e) => {
      const row = e.target.closest('[data-game]');
      const entry = row && this.games.find((g) => g.id === +row.dataset.game);
      const game = entry && unpackGame(entry);
      if (game) this.open(game);
    });
    this.$('.in-h').addEventListener('click', () => { this.insightsOpen = !this.insightsOpen; this._insights(); });
    const plot = this.$('.rv-plot');
    const point = (e) => { const r = plot.getBoundingClientRect(); this._touch((e.clientX - r.left) / r.width); };
    let held = null; // a tapped dot: small finger movements must not leave it
    plot.addEventListener('pointerdown', (e) => {
      const ply = this._dotAt(e);
      held = ply == null ? null : { x: e.clientX };
      if (ply == null) point(e); else this._go(ply);
    });
    plot.addEventListener('pointermove', (e) => {
      if (held && Math.abs(e.clientX - held.x) < DOT_PX / 2) return;
      if (e.buttons || (e.pointerType === 'mouse' && this.ply == null)) { held = null; point(e); }
    });
    plot.addEventListener('pointerleave', () => { if (this.ply == null) this._read(null); });
    this._render();
  }

  get game() { return this.archive || this.live; }

  setGame(game) {
    this.live = game;
    if (!this.archive) { if (this.ply != null && (!game || this.ply > game.history.length)) this.ply = null; this._render(); }
  }

  setSide(side) {
    if (this.side === side) return;
    this.side = side;
    if (!this.archive) { this._names(); this._summary(); this._moments(); }
  }

  /** games: journal entries, newest first. */
  setGames(games) {
    this.games = games;
    this._insights();
    this.explorer.setGames(games);
    const avg = averageAccuracy(games);
    this.$('.gm-avg').textContent = avg == null ? '' : `average ${avg.toFixed(1)}%`;
    this.$('.gm-clear').style.display = games.length ? '' : 'none';
    this._journal();
  }

  _journal() {
    const games = this.games, shown = this.allGames ? games : games.slice(0, GAMES_SHOWN);
    this._more('.gm-all', games.length > GAMES_SHOWN, this.allGames, games.length);
    this.$('.gm-list').innerHTML = games.length ? shown.map((g) => `<button class="line mom" data-game="${g.id}"${g.uci ? '' : ' disabled'}><span>${when(g.id)} · ${g.spar ? `practice ${g.spar}` : g.side === 'w' ? 'White' : 'Black'} · moves: ${Math.ceil(g.plies / 2)}${g.opening ? `<br><small>${esc(g.opening)}</small>` : ''}</span><b>${g.own.toFixed(1)}%</b></button>`).join('')
      : '<div class="sub">A game appears here after move five</div>';
  }

  /** Button under a shortened list. */
  _more(sel, needed, all, n) {
    this.$(sel).style.display = needed ? '' : 'none';
    this.$(sel).textContent = all ? 'Show less' : `Show all ${n}`;
  }

  /** Patterns over the journal; computed only while the section is open, game by game, since each one has to be replayed. */
  async _insights() {
    const sec = this.$('.in-sec'), body = this.$('.in-body');
    const usable = this.games.filter((g) => g.uci).length;
    sec.style.display = usable >= MIN_INSIGHT_GAMES ? '' : 'none';
    sec.classList.toggle('open', !!this.insightsOpen);
    const games = this.games;
    if (!this.insightsOpen || usable < MIN_INSIGHT_GAMES) { body.innerHTML = ''; return; }
    const done = await eachGame(games, factsOf, () => this.games === games && this.insightsOpen, (i, n) => { if (!body.querySelector('.in-plot')) body.innerHTML = `<div class="sub">Looking through your games: ${i} of ${n}</div>`; });
    if (done) body.innerHTML = insightsHtml(insights(games));
  }

  /** game: from the journal; null goes back to the current game. */
  open(game) {
    this.archive = game;
    this.ply = null;
    this._render();
    this.$('.rv-title').scrollIntoView({ block: 'center' });
  }

  _names() {
    const side = this.archive ? this.archive.side : this.side;
    for (const [c, label] of [['w', 'White'], ['b', 'Black']]) this.$(`.rv-name-${c}`).textContent = c === side ? `${label} · you` : label;
  }

  _render() {
    const game = this.game;
    const rv = game && game.review;
    const pts = rv ? rv.points : [];
    const total = Math.max(1, game ? game.history.length : 1);
    this.total = total;
    this.$('.rv-back').style.display = this.archive ? '' : 'none';
    this.$('.rv-title').textContent = this.archive ? `Game of ${when(this.archive.id)}` : 'Game flow';
    this.$('.rv-open').textContent = (game && game.opening) || '';
    this.$('.rv-show').style.display = game && game.history.length ? '' : 'none';
    this._names();
    this._summary();
    const x = (ply) => ((ply / total) * 100).toFixed(2), y = (p) => (100 - p.win).toFixed(2);
    const line = pts.map((p) => `${x(p.ply)},${y(p)}`).join(' ');
    this.$('.rv-plot svg').innerHTML = `<line x1="0" x2="100" y1="50" y2="50" class="mid"/>` + (pts.length > 1
      ? `<polygon points="${x(pts[0].ply)},100 ${line} ${x(pts[pts.length - 1].ply)},100"/><polyline points="${line}"/>` : '');
    this.$('.rv-dots').innerHTML = (rv ? rv.moves : []).filter((m) => m.mark).map((m) => {
      const p = pts.find((q) => q.ply === m.ply);
      return `<i class="${m.mark === '?!' ? 'minor' : markClass(m.mark)}" data-ply="${m.ply}" style="left:${x(p.ply)}%;top:${y(p)}%"></i>`;
    }).join('');
    this.$('.rv-last').textContent = rv && total > 1 ? `move ${Math.ceil(total / 2)}` : '';
    this.$('.rv-note').textContent = !rv ? 'No move list' : rv.pending ? `evaluating, left: ${rv.pending}` : '';
    for (const side of ['w', 'b']) {
      const a = rv && rv.accuracy[side];
      this.$(`.rv-acc-${side}`).textContent = a == null ? '—' : `${a.toFixed(1)}%`;
    }
    this.$('.rv-grades').innerHTML = GRADES.map(([k, label, icon]) => {
      const n = (side) => (rv && rv.grades[side][k]) || 0;
      return `<div class="gr${n('w') + n('b') ? '' : ' none'}"><b>${n('w')}</b><span class="gi g-${k}">${icon}</span><span>${label}</span><b>${n('b')}</b></div>`;
    }).join('');
    this._moments();
    this._viewer();
  }

  /** The user's own mistakes in two lines above everything else. */
  _summary() {
    const rv = this.game && this.game.review, side = this.mySide, known = !!(rv && side && rv.moves.length);
    this.$('.rv-mine').style.display = known ? '' : 'none';
    const worst = known ? costliest(rv.moves, side) : null, row = this.$('.rv-worst');
    row.style.display = worst ? '' : 'none';
    if (!known) return;
    const n = rv.counts[side];
    this.$('.rv-n').textContent = n['?!'] + n['?'] + n['??'] || 'none';
    if (!worst) return;
    row.dataset.ply = worst.ply;
    row.innerHTML = `<span>Costliest: ${moveNumber(worst.ply)} ${esc(worst.san)} <em class="rv-m ${markClass(worst.mark)}">${worst.mark}</em></span><b>−${Math.round(worst.drop)}% ›</b>`;
  }

  /** Ply of the marked move whose dot is under the finger, or null. */
  _dotAt(e) {
    let best = null, d = DOT_PX;
    for (const dot of this.$('.rv-dots').children) {
      const r = dot.getBoundingClientRect(), far = Math.hypot(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2);
      if (far < d) { d = far; best = +dot.dataset.ply; }
    }
    return best;
  }

  /** Shows a move on the board and brings the board into view. */
  _open(ply) {
    this._go(ply);
    this.$('.rv-viewer').scrollIntoView({ block: 'start' });
  }

  get mySide() { return this.archive ? this.archive.side : this.side; }

  /** A swipe over the board steps through the game: to the left forward, to the right back. */
  _swipe(el) {
    let from = null;
    el.addEventListener('pointerdown', (e) => { from = { x: e.clientX, y: e.clientY }; });
    el.addEventListener('pointercancel', () => { from = null; });
    el.addEventListener('pointerup', (e) => {
      if (!from || !this.game || this.ply == null) return;
      const dx = e.clientX - from.x, dy = e.clientY - from.y;
      from = null;
      if (Math.abs(dx) > SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy)) this._nav(dx < 0 ? '1' : '-1');
    });
  }

  _marked() { return (this.game ? this.game.review.moves : []).filter((m) => m.mark && (!this.onlyMine || m.side === this.mySide)); }
  _firstMoment() { const m = this._marked()[0]; return m ? m.ply : this.game.history.length; }

  _moments() {
    for (const b of this.$('.rv-who').children) b.classList.toggle('on', (b.dataset.who === 'mine') === this.onlyMine);
    const marked = this._marked(), list = this.allMoments ? marked : topMoments(marked, MOMENTS_SHOWN);
    this._more('.rv-all', marked.length > MOMENTS_SHOWN, this.allMoments, marked.length);
    this.$('.rv-list').innerHTML = list.length ? list.map((m) => `<button class="line mom${m.ply === this.ply ? ' on' : ''}" data-ply="${m.ply}"><span class="rv-m ${markClass(m.mark)}">${m.mark}</span>${moveNumber(m.ply)} ${esc(m.san)}<b>${m.mark === '!!' ? '' : `−${Math.round(m.drop)}%`}</b></button>`).join('')
      : '<div class="sub none-yet">None yet</div>';
  }

  _nav(to) {
    const last = this.game.history.length;
    if (to === 'start') this._go(0);
    else if (to === 'key') { const list = this._marked(); if (list.length) this._go((list.find((m) => m.ply > this.ply) || list[0]).ply); }
    else this._go(Math.min(last, Math.max(0, this.ply + +to)));
  }

  _go(ply) {
    this.ply = ply;
    this._moments();
    this._viewer();
  }

  _viewer() {
    const open = this.ply != null && !!this.game;
    this.$('.rv-viewer').style.display = open ? '' : 'none';
    this.$('.rv-show').textContent = open ? 'Hide the board' : 'Show on a board';
    this._read(open ? this.ply : null);
    if (!open) return;
    const side = this.archive ? this.archive.side : this.side;
    const v = positionView(this.game, this.ply);
    this.board.set({ fen: v.fen, flipped: side === 'b', last: v.last, arrows: viewArrows(v), mark: viewMark(v) });
    this.$('.rv-at').innerHTML = `<div class="row"><div class="title">${v.move ? `${moveNumber(v.ply)} ${esc(v.move.san)}` : v.ply ? `${moveNumber(v.ply)} ${esc(this.game.played[v.ply - 1])}` : 'Start position'}</div><span class="count">${v.ev ? esc(formatEval(v.ev)) : ''}</span></div>${viewBody(v)}`;
  }

  _touch(at) {
    if (!this.game || !this.game.review.points.length) return;
    let p = this.game.review.points[0];
    for (const q of this.game.review.points) if (Math.abs(q.ply / this.total - at) < Math.abs(p.ply / this.total - at)) p = q;
    if (this.ply != null) this._go(p.ply); else this._read(p.ply);
  }

  /** Readout above the graph: the given position, or the last one. */
  _read(ply) {
    const rv = this.game && this.game.review;
    const out = this.$('.rv-read'), cur = this.$('.rv-cur');
    cur.style.display = ply == null ? 'none' : 'block';
    if (!rv || !rv.points.length) { out.textContent = 'Make the first move'; return; }
    const p = ply == null ? rv.points[rv.points.length - 1] : rv.points.find((q) => q.ply === ply);
    if (ply != null) cur.style.left = `${(ply / this.total) * 100}%`;
    if (!p) { out.textContent = 'This position is still being evaluated'; return; }
    const m = rv.moves.find((q) => q.ply === p.ply);
    out.innerHTML = `<b>${m ? `${moveNumber(m.ply)} ${esc(m.san)}${m.mark || ''}` : 'Position'}</b> · ${esc(formatEval(p.ev))} · White chances ${Math.round(p.win)}%`;
  }

  async _copyPgn() {
    const b = this.$('.b-pgn');
    const g = this.game;
    const text = g && g.played.length
      ? buildPgn(g.played, g.review, { date: new Date(g.id || Date.now()), side: g.side, opening: g.opening, result: resultOf(terminalEval(g.fens[g.fens.length - 1])) }) : null;
    const ok = text && await copyText(text, this.$('.root'));
    b.textContent = !text ? 'No moves yet' : ok ? 'Copied' : 'Copy failed';
    setTimeout(() => { b.textContent = 'Copy game as PGN'; }, 1600);
  }
}

export const REVIEW_CSS = `${EXPLORER_CSS}
.rv-back { width: 100%; min-height: 40px; margin-bottom: 10px; }
.rv-show { width: 100%; min-height: 44px; margin-top: 10px; font-size: 14px; }
.rv-board { width: min(100%, 50vh); margin: 0 auto 10px; }
@media (orientation: landscape) and (max-height: 500px) {
  .rv-viewer { display: grid; grid-template-columns: auto 1fr; column-gap: 14px; align-content: start; grid-template-rows: auto 1fr; }
  .rv-viewer .rv-board { grid-row: 1 / span 2; width: calc(96vh - 126px); margin: 0 0 10px; }
}
.rv-who { flex: 0 0 auto; margin: 0; }
.rv-who .chip { flex: 0 0 auto; min-height: 32px; padding: 4px 12px; font-size: 12px; }
.rv-nav { display: flex; gap: 8px; margin-bottom: 10px; }
.rv-nav .chip { min-height: 44px; font-size: 15px; }
.rv-nav .chip:last-child { flex: 2.4; font-size: 13px; }
.rv-at .grade { margin-top: 6px; }
.in-sec .in-body { display: none; }
.in-sec.open .in-body { display: block; }
.in-sec.open .in-h span { transform: rotate(90deg); }
.in-t { font-size: 12px; font-weight: 700; color: rgba(255,255,255,.6); margin: 16px 0 8px; }
.in-plot { position: relative; height: 90px; border-radius: 10px; background: rgba(0,0,0,.45); }
.in-plot svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.in-plot polyline { fill: none; stroke: #fff; stroke-width: 2; stroke-linejoin: round; vector-effect: non-scaling-stroke; }
.in-plot .mid { stroke: rgba(255,255,255,.15); vector-effect: non-scaling-stroke; }
.in-plot em { position: absolute; width: 8px; height: 8px; margin: -4px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px #08080a; }
.in-plot em.sp { background: #08080a; box-shadow: 0 0 0 1.5px #fff; }
.in-plot .hi, .in-plot .lo { position: absolute; left: 6px; font-size: 10px; color: rgba(255,255,255,.5); }
.in-plot .hi { top: 3px; } .in-plot .lo { bottom: 3px; }
.in-row { display: grid; grid-template-columns: 1fr 34% 40px; align-items: center; gap: 0 10px; min-height: 30px; padding: 4px 0; font-size: 13px; color: rgba(255,255,255,.85); }
.in-row i { height: 6px; border-radius: 3px; background: rgba(255,255,255,.12); overflow: hidden; }
.in-row u { display: block; height: 100%; border-radius: 3px; background: #fff; }
.in-row b { text-align: right; color: #fff; }
.in-row small { display: block; margin-top: 1px; font-size: 11px; color: rgba(255,255,255,.5); }
.in-say { margin-top: 8px; font-size: 13px; color: #fff; }
.in-miss { border: 0; margin: 0; padding: 0; }
.in-miss b { font-family: inherit; }
.mom.on { color: #fff; }
.mom:disabled { cursor: default; opacity: .6; }
`;
