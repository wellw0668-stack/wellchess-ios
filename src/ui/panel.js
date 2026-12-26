import { PANEL_CSS } from './styles.js';
import { UI_ELO_MIN, UI_ELO_MAX, LOW_MODEL_CALIBRATION, ENGINE_ELO_MIN } from '../config/strength.js';
import { formatEval } from '../core/uci.js';
import iconUrl from '../assets/icon-160.png';
import { nativeCmd } from '../diag.js';
import { repertoireFor } from '../core/repertoire.js';

const POOLS = [['auto', 'Авто'], ['bullet', 'Пуля'], ['blitz', 'Блиц'], ['rapid', 'Рапид']];
const POOL_NAME = { bullet: 'пуля', blitz: 'блиц', rapid: 'рапид' };
const MODE_NAME = { native: 'UCI_Elo', low: 'модель', full: 'макс', book: 'книга', repertoire: 'дебют' };

const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class Panel {
  constructor(settings, onChange) {
    this.s = settings;
    this.onChange = onChange;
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
    if (!this.host.isConnected) document.documentElement.appendChild(this.host);
    this._placeFab();
  }

  _html() {
    return `<div class="root">
  <button class="fab" aria-label="WellChess"><img src="${iconUrl}" alt=""><span class="badge">⚡</span></button>
  <div class="mini"></div>
  <div class="panel" role="dialog" aria-label="WellChess">
    <div class="head">
      <img src="${iconUrl}" alt="">
      <div class="brand"><b>WellChess</b><div class="status"><i></i><span class="st-text">Ищу доску…</span></div></div>
      <div class="sw master" title="Вкл/выкл"></div>
      <button class="x" aria-label="Закрыть">×</button>
    </div>

    <div class="card">
      <div class="label lbl-main">Лучший ход</div>
      <div class="main"><div class="san muted">—</div><div class="pill">0.0</div></div>
      <div class="lines"></div>
    </div>

    <div class="sec">
      <div class="row"><div><div class="title">Уровень игры</div><div class="sub sub-pool">Рейтинг chess.com</div></div><div class="elo">1200</div></div>
      <div class="chips">${POOLS.map(([k, n]) => `<button class="chip" data-pool="${k}">${n}</button>`).join('')}</div>
      <input class="elo-range" type="range" min="${UI_ELO_MIN}" max="${UI_ELO_MAX}" step="25">
      <div class="ticks"><span>400</span><span>1000</span><span>1600</span><span>2200</span><span>3000</span></div>
      <div class="eff">—</div>
    </div>

    <div class="sec">
      <div class="tg" data-k="showArrows"><div><div class="title">Стрелки на доске</div><div class="sub">Белая — твой ход</div></div><div class="sw"></div></div>
      <div class="tg" data-k="predict"><div><div class="title">Ход соперника и премув</div><div class="sub">Розовая — ожидаемый ответ, голубая — премув</div></div><div class="sw"></div></div>
      <div class="tg" data-k="book"><div><div class="title">Дебютная книга</div><div class="sub">Теория в первых ходах, слабее рейтинг — раньше выход из книги</div></div><div class="sw"></div></div>
      <div class="tg" data-k="showEvalBar"><div><div class="title">Шкала оценки</div><div class="sub">Полоса у края доски</div></div><div class="sw"></div></div>
      <div class="tg" data-k="pressure.enabled"><div><div class="title">Режим цейтнота</div><div class="sub">Меньше времени — слабее и быстрее, как человек</div></div><div class="sw"></div></div>
    </div>

    <div class="sec">
      <div class="title">Дебюты и гамбиты</div>
      <div class="sub">Подсказка ведёт по выбранной линии, пока соперник в ней. Можно выбрать несколько или ни одного</div>
      ${[['w', 'За белых'], ['b', 'За чёрных']].map(([side, label]) => `
      <div class="kv"><span>${label}</span><b class="v-rep-${side}"></b></div>
      <div class="chips wrap">${repertoireFor(side).map((r) => `<button class="chip" data-rep="${r.id}" data-side="${side}">${esc(r.name)}</button>`).join('')}</div>`).join('')}
    </div>

    <div class="sec adv">
      <div class="adv-h"><div class="title">Тонкая настройка</div><span>›</span></div>
      <div class="adv-b">
        <div class="kv"><span>Цейтнот начинается с</span><b class="v-thr"></b></div>
        <input class="r-thr" type="range" min="30" max="300" step="5">
        <div class="kv"><span>Падение силы на нуле</span><b class="v-drop"></b></div>
        <input class="r-drop" type="range" min="0" max="600" step="10">
        <div class="kv"><span>Книга не дальше</span><b class="v-book"></b></div>
        <input class="r-book" type="range" min="2" max="30" step="1">
        <div class="kv"><span>Поправка шкалы (<span class="v-offpool"></span>)</span><b class="v-off"></b></div>
        <input class="r-off" type="range" min="-600" max="600" step="10">
        <div class="note n-cal"></div>
      </div>
    </div>

    <div class="sec adv diag">
      <div class="adv-h diag-h"><div class="title">Диагностика</div><span>›</span></div>
      <div class="adv-b">
        <div class="tg t-adblock"><div><div class="title">Блокировать рекламу</div><div class="sub">Экономит память: без этого iOS может выгружать страницу с ботами</div></div><div class="sw"></div></div>
        <div class="title" style="margin-top:10px">Сейчас</div>
        <div class="diag-live"></div>
        <div class="title" style="margin-top:10px">Журнал</div>
        <div class="diag-list"></div>
        <div class="diag-btns"><button class="chip d-reload">Обновить страницу</button><button class="chip d-clear">Очистить журнал</button></div>
      </div>
    </div>

    <div class="foot">
      <div class="stat"><b class="f-depth">—</b><span>глубина</span></div>
      <div class="stat"><b class="f-nps">—</b><span>kN/s</span></div>
      <div class="stat"><b class="f-mode">—</b><span>режим</span></div>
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
        ? `<b class="opp">${r.turn === 'b' ? '…' : ''}${esc(r.san.move)}</b><span>премув ${esc(r.san.reply)}</span>${ev}`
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
    this.pool = pool;
    this.poolAuto = auto;
    this._applySettings();
  }

  _applySettings() {
    const s = this.s;
    this.$('.fab').classList.toggle('off', !s.enabled);
    this.$('.master').classList.toggle('on', s.enabled);
    this.$('.panel').classList.toggle('open', s.panelOpen);
    this._updateMini();
    if (s.panelOpen) requestAnimationFrame(() => this._placePanel());
    for (const tg of this.root.querySelectorAll('.tg[data-k]')) {
      const k = tg.dataset.k;
      const on = k === 'pressure.enabled' ? s.pressure.enabled : !!s[k];
      tg.querySelector('.sw').classList.toggle('on', on);
    }
    for (const c of this.root.querySelectorAll('.chip[data-pool]')) {
      const k = c.dataset.pool;
      c.classList.toggle('on', s.pool === k);
      c.innerHTML = POOLS.find((p) => p[0] === k)[1] + (k === 'auto' && s.pool === 'auto' ? `<span class="auto">${POOL_NAME[this.pool]}</span>` : '');
    }
    for (const c of this.root.querySelectorAll('.chip[data-rep]')) c.classList.toggle('on', s.repertoire[c.dataset.side].includes(c.dataset.rep));
    for (const side of ['w', 'b']) this.$(`.v-rep-${side}`).textContent = s.repertoire[side].length ? `выбрано ${s.repertoire[side].length}` : 'нет';
    const elo = s.elo[this.pool];
    const r = this.$('.elo-range');
    r.value = elo;
    r.style.setProperty('--p', `${((elo - UI_ELO_MIN) / (UI_ELO_MAX - UI_ELO_MIN)) * 100}%`);
    this.$('.elo').textContent = elo;
    this.$('.sub-pool').textContent = `Рейтинг chess.com · ${POOL_NAME[this.pool]}`;
    this.$('.adv').classList.toggle('open', s.advancedOpen);
    this.$('.r-thr').value = s.pressure.thresholdSec;
    this.$('.v-thr').textContent = `${Math.floor(s.pressure.thresholdSec / 60)}:${String(s.pressure.thresholdSec % 60).padStart(2, '0')}`;
    this.$('.r-drop').value = s.pressure.maxEloDrop;
    this.$('.v-drop').textContent = `−${s.pressure.maxEloDrop} Elo`;
    this.$('.r-book').value = s.bookMaxPlies;
    this.$('.v-book').textContent = `${Math.ceil(s.bookMaxPlies / 2)}-го хода`;
    const off = s.scaleOffset[this.pool];
    this.$('.r-off').value = off;
    this.$('.v-off').textContent = `${off > 0 ? '+' : ''}${off}`;
    this.$('.v-offpool').textContent = POOL_NAME[this.pool];
    const cal = LOW_MODEL_CALIBRATION;
    this.$('.n-cal').textContent =
      `Выше ${ENGINE_ELO_MIN} силу задаёт сам Stockfish (UCI_Elo, шкала CCRL). Ниже — своя модель: ` +
      (cal.measured ? `откалибрована матчами (${cal.source}).` : 'ещё не откалибрована.') +
      ' Поправка шкалы переводит рейтинг chess.com в шкалу движка; подбери её по «Рейтингу партии» в обзоре chess.com.';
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
    if (!this.$('.diag').classList.contains('open')) return;
    const lines = this.diag.lines();
    this.$('.diag-live').textContent = this.diag.live || '—';
    this.$('.diag-list').innerHTML = lines.length
      ? lines.map((l) => `<div class="dl${l.bad ? ' bad' : ''}"><span>${l.time}</span>${esc(l.text)}${l.detail ? `<em>${esc(l.detail)}</em>` : ''}</div>`).join('')
      : '<div class="dl">Событий нет</div>';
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
      this.$('.lbl-main').textContent = r && r.terminal ? 'Партия окончена' : 'Подсказка';
      san.textContent = '—';
      san.className = 'san muted';
      lines.innerHTML = '';
    } else if (r.kind === 'own') {
      this.$('.lbl-main').textContent = r.repertoire ? `Твой ход · ${r.repertoire}` : r.fromBook ? 'Твой ход · дебютная книга' : 'Твой ход';
      san.textContent = r.san.move;
      san.className = 'san';
      lines.innerHTML =
        (r.san.reply ? `<div class="line"><span class="dot r"></span>Соперник ответит<b>${esc(r.san.reply)}</b></div>` : '') +
        (r.san.answer ? `<div class="line"><span class="dot a"></span>Премув после этого<b>${esc(r.san.answer)}</b></div>` : '');
    } else {
      this.$('.lbl-main').textContent = 'Ход соперника';
      san.textContent = r.san.move ? `${r.turn === 'b' ? '…' : ''}${r.san.move}` : '—';
      san.className = r.san.move ? 'san opp' : 'san muted';
      lines.innerHTML = r.san.reply ? `<div class="line"><span class="dot a"></span>Премув<b>${esc(r.san.reply)}</b></div>` : '';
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
        ? `⚡ Цейтнот: сила −${eff.drop}, движок ${eff.engineElo}, думает ${(info.think / 1000).toFixed(1)} с`
        : `Движок играет на ${eff.engineElo} · думает ${(info.think / 1000).toFixed(1)} с`;
      this.$('.fab').classList.toggle('pressure', hot);
    }
    if (r && r.depth) {
      this.$('.f-depth').textContent = r.depth;
      this.$('.f-nps').textContent = Math.round((r.nps || 0) / 1000);
    }
    if (r && r.plan) this.$('.f-mode').textContent = r.repertoire ? 'дебют' : r.fromBook ? 'книга' : r.kind === 'own' ? MODE_NAME[r.plan.mode] : 'прогноз';
  }
}
