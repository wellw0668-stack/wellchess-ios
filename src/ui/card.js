import { formatEval } from '../core/uci.js';
import { otherMoves } from '../core/alternative.js';
import { moveNumber, winChance } from '../core/review.js';

export const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const risky = (r) => !!(r.premove && !r.premove.safe);
const WARN = '⚠\uFE0E';

/** Class of a move mark: rose for blunders, white for brilliant moves, amber for the rest. */
export const markClass = (mark) => (mark === '??' ? 'bad' : mark === '!!' ? 'top' : '');

const GRADE_TEXT = { brilliant: 'Brilliant move', best: 'Best move', excellent: 'Excellent move', good: 'Good move', inaccuracy: 'Inaccuracy', mistake: 'Mistake', blunder: 'Blunder' };

const why = (list) => (list && list.length ? `<ul class="why">${list.map((t) => `<li>${esc(t)}</li>`).join('')}</ul>` : '');
const alts = (list) => (list && list.length ? `<div class="alts"><span>Also possible</span>${list.map((a) => `<b>${esc(a.san)}</b><em>${esc(formatEval(a.eval))}</em>`).join('')}</div>` : '');

/** Winning chances of `side` in whole percent, or null. */
function chanceOf(ev, side) {
  if (!ev || !side) return null;
  const white = winChance(ev);
  return Math.round(side === 'w' ? white : 100 - white);
}

function odds(ev, side) {
  const mine = chanceOf(ev, side);
  if (mine == null) return '';
  return `<div class="odds" role="img" aria-label="Your chances ${mine}%"><i style="width:${mine}%"></i></div><div class="odds-t"><span>Your chances</span><b>${mine}%</b></div>`;
}

function premoveNote(r) {
  if (!r.premove) return '';
  if (risky(r)) return `<div class="line warn">${WARN} Risky${r.premove.against ? `: bad against ${esc(r.premove.against)}` : ''}</div>`;
  return r.premove.checked ? '<div class="line ok">Checked against other replies</div>' : '';
}

const habitNote = (h) => (h ? `<div class="line warn habit">Not ${esc(h.san)} again: ${Math.round(h.lost)}% lost on average in ${h.games} games</div>` : '');

const resultText = (ev, side) => (ev.mate == null ? 'Draw' : (ev.mate > 0 ? 'w' : 'b') === side ? 'You won' : 'You lost');

/** Summary after mate or stalemate. */
function gameOver(game, side) {
  const { accuracy, counts, pending } = game.review, last = game.review.points.at(-1).ev, opp = side === 'w' ? 'b' : 'w';
  const title = resultText(last, side);
  const row = (name, c) => `<div class="kv"><span>${name}</span><b>${accuracy[c] == null ? '—' : `${accuracy[c].toFixed(1)}%`}</b></div>`;
  const n = counts[side];
  return { label: 'Game over', san: title, cls: '', ev: last, pill: last.mate == null ? '½' : '#',
    body: pending ? `<div class="line">Evaluating the game, positions left: ${pending}</div>`
      : `${row('Your accuracy', side)}${row('Opponent', opp)}<div class="kv"><span>Your mistakes and blunders</span><b>${n['?'] + n['??']}</b></div><button class="chip reveal" data-review>Open the review</button>` };
}

/**
 * Text of the hint card. level: 0 nothing revealed, 1 the piece to move, 2 the whole move.
 * habit: a costly move the user often plays here (core/explorer.js habitAt) or null; game: the current game (core/moments.js) for the summary at its end.
 * more: everything known about the move, not only its main reason. pending: {own, guess} while there is no result yet; guess is the opponent's expected move from the last forecast.
 * coach: {reasons: [string], piece: 'knight', from: 'g1'} for the own move or null. Returns {label, san, cls, body, ev}.
 */
export function hintCard(r, { level, coach, side, showWhy, habit = null, game = null, more = true, pending = null }) {
  if (r && r.terminal && game && game.review.points.length) return gameOver(game, side);
  if (!r && pending) {
    return pending.guess ? { label: 'Opponent to move', san: pending.guess, cls: 'opp', body: '<div class="line ok">Expected. Checking your premove…</div>', ev: null }
      : { label: pending.own ? 'Your move' : 'Opponent to move', san: 'Thinking…', cls: 'soft wait', body: '', ev: null };
  }
  if (!r || !r.move) return { label: r && r.terminal ? 'Game over' : 'Hint', san: '—', cls: 'muted', body: '', ev: r && r.eval };
  if (r.kind === 'own') {
    const label = r.repertoire ? `Your move · ${esc(r.repertoire)}` : r.fromBook ? 'Your move · opening book' : 'Your move';
    if (level < 2) {
      const text = level === 1 && coach ? `Move the ${coach.piece} on ${coach.from}` : 'Your hint is ready';
      return { label, san: text, cls: 'soft', ev: r.eval,
        body: `<button class="chip reveal" data-reveal>${level === 1 ? 'Show the move' : 'Give me a clue'}</button>${habitNote(habit)}${odds(r.eval, side)}` };
    }
    const reasons = showWhy && coach ? coach.reasons : [];
    const rest = why(reasons.slice(1)) + (r.san.reply ? `<div class="line"><span class="dot r"></span>Opponent replies<b>${esc(r.san.reply)}</b></div>` : '') +
      (r.san.answer ? `<div class="line"><span class="dot a"></span>Then premove<b>${esc(r.san.answer)}</b></div>` : '') +
      (showWhy ? alts(otherMoves(r, habit)) : '');
    return { label, san: r.san.move, cls: '', ev: r.eval,
      body: why(reasons.slice(0, 1)) + (habit && habit.uci !== r.move ? habitNote(habit) : '') + odds(r.eval, side) +
        (rest ? `${more ? `<div class="rest">${rest}</div>` : ''}<button class="more" data-more aria-expanded="${more}">${more ? 'Less' : 'More about this move'}</button>` : '') };
  }
  return { label: 'Opponent\'s move', san: `${r.turn === 'b' ? '…' : ''}${r.san.move}`, cls: 'opp', ev: r.eval,
    body: odds(r.eval, side) + (!r.san.reply ? '' : level < 2 ? '<button class="chip reveal" data-reveal>Show my premove</button>'
      : `<div class="line"><span class="dot a"></span>Premove<b>${esc(r.san.reply)}</b></div>${premoveNote(r)}`) };
}

/** Card while an earlier position is on the board. v: positionView() of core/moments.js. */
export function viewCard(v, side) {
  const m = v.move;
  const title = m ? `${moveNumber(m.ply)} ${m.san}` : 'Start position';
  return { label: 'Reviewing the game', san: title, cls: 'view', ev: v.ev, body: viewBody(v) + odds(v.ev, side) };
}

/** Verdict on the move that led to the position and what is best now. */
export function viewBody(v) {
  const m = v.move;
  const grade = m ? `<div class="grade ${markClass(m.mark)}">${m.mark ? `<b>${m.mark}</b> ` : ''}${GRADE_TEXT[m.grade]}${m.drop >= 1 ? ` · −${Math.round(m.drop)}% chances` : ''}</div>` : '';
  const better = v.better ? `<div class="line"><span class="dot w"></span>Better was<b>${esc(v.better.san)}</b></div>${why(v.better.reasons)}` : '';
  const next = v.next ? `<div class="line"><span class="dot w"></span>Best now<b>${esc(v.next.san)}</b></div>${why(v.next.reasons)}` : '';
  return grade + better + next;
}

/** Label next to the floating button while the panel is closed; '' hides it. */
export function miniText(r, { level, coach, predict, view }) {
  if (view) {
    const m = view.move;
    const best = view.next ? `<span class="w">best ${esc(view.next.san)}</span>` : '';
    return `${m ? `<b>${esc(m.san)}${m.mark || ''}</b>` : ''}${best}${view.ev ? `<em>${esc(formatEval(view.ev))}</em>` : ''}`;
  }
  if (!r || !r.move) return '';
  const ev = r.eval ? `<em>${esc(formatEval(r.eval))}</em>` : '';
  if (r.kind === 'own') {
    if (level < 2) return `<b class="soft">${level === 1 && coach ? `${coach.piece} ${coach.from}` : 'Hint'}</b><span class="w">${level === 1 ? 'show move' : 'tap'}</span>${ev}`;
    return `<b>${esc(r.san.move)}</b>${r.san.answer && predict ? `<span>→ ${esc(r.san.answer)}</span>` : ''}${ev}`;
  }
  if (!predict || !r.san.reply || level < 2) return ev;
  return `<b class="opp">${r.turn === 'b' ? '…' : ''}${esc(r.san.move)}</b><span${risky(r) ? ' class="risk"' : ''}>premove ${esc(r.san.reply)}${risky(r) ? ` ${WARN}` : ''}</span>${ev}`;
}

const say = (dot, text) => `<span class="dot ${dot}"></span><b>${esc(text)}</b>`;

/**
 * The narrow strip under the board on a phone: {san, cls, chance, ev, line}, line is HTML. san is '' while there is nothing to show.
 * Parameters as in hintCard; predict: the user wants the opponent's move and the premove.
 */
export function stripText(r, { level, coach, side, predict, view = null, habit = null, game = null, pending = null }) {
  const out = (san, cls, ev, line) => ({ san, cls, ev: ev || null, chance: chanceOf(ev, side), line });
  if (view) {
    const m = view.move, line = view.better ? `Better was ${say('w', view.better.san)}` : view.next ? `Best now ${say('w', view.next.san)}` : '';
    return out(m ? `${moveNumber(m.ply)} ${m.san}${m.mark || ''}` : 'Start position', 'view', view.ev, line);
  }
  if (r && r.terminal && game && game.review.points.length) {
    const { accuracy, pending, points } = game.review, own = accuracy[side], ev = points.at(-1).ev;
    return { ...out(resultText(ev, side), 'soft', null, pending ? 'Evaluating the game…' : `${own == null ? '' : `Your accuracy ${own.toFixed(1)}% · `}tap for the summary`) };
  }
  if (!r && pending && pending.guess) return out(pending.guess, 'opp', null, 'Checking the premove…');
  if (!r || !r.move) return out('', '', r && r.eval, '');
  if (r.kind === 'own') {
    if (level < 2) return out(level === 1 && coach ? `Move the ${coach.piece} on ${coach.from}` : 'Your hint is ready', 'soft', r.eval, level === 1 ? 'Tap to show the move' : 'Tap for a clue');
    const warn = habit && habit.uci !== r.move ? `<span class="warn">${WARN} Not ${esc(habit.san)} again</span>` : '';
    const next = !predict || !r.san.reply ? '' : say('r', r.san.reply) + (r.san.answer ? say('a', r.san.answer) : '');
    return out(r.san.move, '', r.eval, next + warn);
  }
  if (!predict) return out('Opponent to move', 'soft', r.eval, '');
  const premove = !r.san.reply ? '' : level < 2 ? 'Tap to show my premove'
    : risky(r) ? `<span class="warn">${WARN} Risky premove ${esc(r.san.reply)}</span>` : `Premove ${say('a', r.san.reply)}`;
  return out(`${r.turn === 'b' ? '…' : ''}${r.san.move}`, 'opp', r.eval, premove);
}
