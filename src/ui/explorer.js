import { Chess } from 'chess.js';
import { MiniBoard } from './board.js';
import { esc } from './card.js';
import { eachGame } from '../core/moments.js';
import { explore, openingSteps, siteGames, weakSpots } from '../core/explorer.js';
import { openingName } from '../core/opening.js';
import { uciToSan } from '../core/position.js';
import { moveNumber } from '../core/review.js';

const START = new Chess().fen();
const MIN_GAMES = 2;
const COSTLY = 4; // points of winning chances from which a move is marked as weak

export const EXPLORER_HTML = `<div class="sec ex-sec"><div class="adv-h ex-h"><div class="title">My openings</div><span>›</span></div><div class="ex-body">
  <div class="sub ex-wait"></div>
  <div class="ex-main">
    <div class="ex-weak"></div>
    <div class="chips ex-sides"><button class="chip" data-ex="w">White</button><button class="chip" data-ex="b">Black</button></div>
    <div class="row ex-top"><div class="ex-name"></div><span class="count ex-count"></span></div>
    <div class="ex-board"></div>
    <div class="rv-nav"><button class="chip" data-ex="start">Start</button><button class="chip" data-ex="back">Previous move</button></div>
    <div class="ex-moves"></div>
    <div class="note">Bright arrow: the engine's move. Grey arrow: your usual one. Games on the site only, first 12 moves.</div>
  </div>
</div></div>`;

/** Section "My openings" of the review tab: what the user plays in each opening position and what it costs. */
export class Explorer {
  constructor(root) {
    this.$ = (sel) => root.querySelector(sel);
    this.games = [];
    this.side = null;
    this.path = [];
    this.isOpen = false;
    this.board = new MiniBoard(this.$('.ex-board'), (uci) => this._go([...this.path, uci], uci));
    this.$('.ex-h').addEventListener('click', () => { this.isOpen = !this.isOpen; this._load(); });
    this.$('.ex-main').addEventListener('click', (e) => {
      const b = e.target.closest('[data-ex], [data-move], [data-weak]');
      if (!b) return;
      const { ex, move, weak } = b.dataset;
      if (ex === 'w' || ex === 'b') { this.side = ex; this._go([]); }
      else if (ex === 'start') this._go([]);
      else if (ex === 'back') this._go(this.path.slice(0, -1));
      else if (move) this._go([...this.path, move], move);
      else if (weak) { const s = this.weak[+weak]; this.side = s.side; this._go(s.path); }
    });
  }

  /** games: journal entries, newest first. */
  setGames(games) { this.games = games; this._load(); }

  async _load() {
    const sec = this.$('.ex-sec'), games = this.games, usable = siteGames(games);
    sec.style.display = usable.length >= MIN_GAMES ? '' : 'none';
    sec.classList.toggle('open', this.isOpen);
    if (!this.isOpen || usable.length < MIN_GAMES) return;
    const wait = this.$('.ex-wait');
    const done = await eachGame(usable, openingSteps, () => this.games === games && this.isOpen, (i, n) => { wait.textContent = `Looking through your games: ${i} of ${n}`; });
    if (!done) return;
    wait.textContent = '';
    this.weak = weakSpots(games);
    this.side = this.side || (usable.filter((g) => g.side === 'w').length * 2 >= usable.length ? 'w' : 'b');
    this.$('.ex-weak').innerHTML = this.weak.length ? `<div class="in-t">Moves that keep costing you</div>${this.weak.map((s, i) => `<button class="line mom" data-weak="${i}"><span>${moveNumber(s.path.length + 1)} ${esc(s.san)}<br><small>${s.side === 'w' ? 'White' : 'Black'} · games: ${s.games}</small></span><b>−${Math.round(s.lost)}%</b></button>`).join('')}` : '';
    this._go(this.path);
  }

  /** last: the move just made, for the animation. */
  _go(path, last = path.at(-1) || null) {
    this.path = path;
    const g = new Chess();
    for (const u of path) g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    const fen = path.length ? g.fen() : START;
    const d = explore(this.games, this.side, fen);
    const usual = d.moves[0] ? d.moves[0].uci : null;
    const mine = g.turn() === this.side;
    const arrows = [];
    if (d.best) arrows.push({ uci: d.best, kind: 'move', label: null });
    if (usual && usual !== d.best) arrows.push({ uci: usual, kind: 'played', label: null });
    this.board.set({ fen, flipped: this.side === 'b', last, arrows, interactive: true });
    for (const b of this.$('.ex-sides').children) b.classList.toggle('on', b.dataset.ex === this.side);
    for (const k of ['start', 'back']) this.$(`[data-ex="${k}"]`).disabled = !path.length;
    this.$('.ex-name').textContent = openingName(g.history()) || (path.length ? g.history().slice(-4).join(' ') : 'Start position');
    this.$('.ex-count').textContent = d.games ? `games: ${d.games}` : '';
    const better = mine && d.best ? uciToSan(fen, [d.best])[0] : null;
    this.$('.ex-moves').innerHTML = d.moves.length
      ? `<div class="in-t">${mine ? 'You played' : 'Opponents played'}<em>your chances</em></div>${d.moves.map((m) => {
        const costly = mine && m.lost >= COSTLY && m.uci !== d.best;
        return `<button class="in-row ex-row" data-move="${m.uci}"><span>${moveNumber(path.length + 1)} ${esc(m.san)}<small${costly ? ' class="cost"' : ''}>games: ${m.games}${costly ? ` · costs ${Math.round(m.lost)}%${better ? `, better ${esc(better)}` : ''}` : ''}</small></span><i><u style="width:${m.chance == null ? 0 : m.chance.toFixed(1)}%"></u></i><b>${m.chance == null ? '—' : `${m.chance.toFixed(0)}%`}</b></button>`;
      }).join('')}`
      : `<div class="sub">${this.games.some((x) => x.side === this.side) ? 'None of your games came here' : `No games with ${this.side === 'w' ? 'White' : 'Black'} yet`}</div>`;
  }
}

export const EXPLORER_CSS = `
.ex-sec .ex-body { display: none; }
.ex-sec.open .ex-body { display: block; }
.ex-sec.open .ex-h span { transform: rotate(90deg); }
.ex-wait:not(:empty) + .ex-main { display: none; }
.ex-sides { margin: 12px 0 10px; }
.ex-top { margin-bottom: 8px; }
.ex-name { font-size: 14px; font-weight: 700; color: #fff; }
.ex-board { width: min(100%, 50vh); margin: 0 auto 10px; }
.ex-moves .in-t { display: flex; justify-content: space-between; }
.ex-moves .in-t em { font-style: normal; font-weight: 400; }
.ex-row { width: 100%; min-height: 44px; border: 0; background: none; font-family: inherit; text-align: left; cursor: pointer; }
.ex-row .cost { color: #FFC46B; }
.ex-sec .chip:disabled { opacity: .4; }
`;
