import { effectiveElo, searchPlan, thinkTimeMs } from './strength.js';
import { pickLowModel, lineForMove } from './select.js';
import { whitePov, scoreValue } from './uci.js';
import { fenAfter, isLegalUci, uciToSan, turnOf, complexityOf, hasLegalMove } from './position.js';
import { bookMoves, bookDepth, pickBook, bookKey } from './book.js';
import { repertoireMoves, pickWeighted } from './repertoire.js';
import { INSTANT, PREMOVE } from '../config/strength.js';

const BOOK_EVAL_MS = 500; // short search used only for the eval bar while an opening move is shown
const STALE = Symbol('stale');

/**
 * Our move in `fen` at the user's level: a move already promised as a premove, then the chosen openings,
 * then the general book, then the engine limited to the rating.
 * onPick(choice) fires as soon as the move is known, before the evaluation search of an opening move ends.
 * Returns {uci, mode, plan, repertoire, fromBook, res, pv} | null (nothing legal) | STALE.
 */
async function ownMove(engine, fen, ctx, { eff, movetime, plies, history, rng, evaluate = true, onPick }) {
  const promised = ctx.promises && ctx.promises.get(bookKey(fen));
  let known = null;
  if (promised && isLegalUci(fen, promised.uci)) known = promised;
  else {
    const rep = repertoireMoves(fen, ctx.repertoire);
    const book = ctx.book && ctx.book.enabled ? bookMoves(fen) : [];
    if (rep.length) {
      const m = pickWeighted(rep, rng);
      known = { uci: m.uci, mode: 'repertoire', repertoire: m.names.join(' / '), fromBook: false };
    } else if (book.length && (plies == null || plies < bookDepth(eff.engineElo, ctx.book.maxPlies))) {
      known = { uci: pickBook(book, eff.engineElo, rng).uci, mode: 'book', repertoire: null, fromBook: true };
    }
  }
  if (known) {
    const plan = { mode: known.mode, multiPv: 1, movetime: Math.min(movetime, BOOK_EVAL_MS) };
    const choice = { ...known, plan, res: { lines: [] }, pv: [known.uci] };
    if (onPick) onPick(choice);
    if (evaluate) {
      const opening = known.mode === 'book' || known.mode === 'repertoire';
      choice.res = await engine.search(fen, { mode: 'full', multiPv: opening ? 1 : 4, movetime: plan.movetime }, null, history);
      if (choice.res.stale) return STALE;
      const line = choice.res.lines.find((l) => l.pv[0] === known.uci);
      if (line) choice.pv = line.pv;
    }
    return choice;
  }

  const plan = searchPlan(eff.engineElo, movetime);
  const res = await engine.search(fen, plan, null, history);
  if (res.stale) return STALE;
  let line;
  if (plan.mode === 'full') line = res.lines[0] || lineForMove(res.lines, res.bestmove);
  else if (plan.mode === 'native') line = lineForMove(res.lines, res.bestmove);
  else line = pickLowModel(res.lines, plan.low, rng);
  if (!line || !isLegalUci(fen, line.pv[0])) return null;
  const choice = { uci: line.pv[0], mode: plan.mode, plan, repertoire: null, fromBook: false, res, pv: line.pv };
  if (onPick) onPick(choice);
  return choice;
}

/** Opponent's likely move from the chosen openings or the book, or null. */
function openingReply(fen, ctx, eff, plies) {
  const rep = repertoireMoves(fen, ctx.repertoire)[0];
  if (rep) return { uci: rep.uci, repertoire: rep.names.join(' / '), fromBook: false };
  if (!ctx.book || !ctx.book.enabled || (plies != null && plies >= bookDepth(eff.engineElo, ctx.book.maxPlies))) return null;
  const m = bookMoves(fen)[0];
  return m ? { uci: m.uci, repertoire: null, fromBook: true } : null;
}

/**
 * Is the premove still acceptable if the opponent plays something else? Checks the opponent's other good
 * moves where the premove is legal (an illegal premove is simply cancelled by the site).
 * Returns {safe, against, checked} or STALE.
 */
export async function checkPremove(engine, fen, predicted, premove, lines, history) {
  if (!lines.length) return { safe: true, against: null, checked: 0 };
  const best = scoreValue(lines[0]);
  const others = lines.filter((l) => l.pv[0] !== predicted && best - scoreValue(l) <= PREMOVE.altWindowCp).slice(0, PREMOVE.alternatives);
  let checked = 0;
  for (const l of others) {
    const after = fenAfter(fen, [l.pv[0]]);
    if (!isLegalUci(after, premove)) continue;
    const res = await engine.search(after, { mode: 'full', multiPv: 1, movetime: PREMOVE.checkMs, searchMoves: [premove] }, null,
      history && [...history, l.pv[0]]);
    if (res.stale) return STALE;
    if (!res.lines.length) continue;
    checked++;
    // The line's score is the opponent's, so our expected score is its negative.
    if (-scoreValue(l) - scoreValue(res.lines[0]) > PREMOVE.maxLossCp) return { safe: false, against: uciToSan(fen, [l.pv[0]])[0] || null, checked };
  }
  return { safe: true, against: null, checked };
}

function keep(ctx, fen, m) {
  if (ctx.promises) ctx.promises.set(bookKey(fen), { uci: m.uci, mode: m.mode, repertoire: m.repertoire, fromBook: m.fromBook });
}

/**
 * On the opponent's turn: chooses the user's answers to their most likely moves and stores them in ctx.promises,
 * so that analyze() shows the hint without a search. Returns the number of new answers, or null when superseded.
 */
export async function prepare(engine, ctx, rng = Math.random) {
  const { fen, history } = ctx;
  const eff = effectiveElo(ctx.elo, ctx.scaleOffset, ctx.clockSec, ctx.pressure);
  const likely = await engine.search(fen, { mode: 'full', multiPv: INSTANT.replies, movetime: INSTANT.forecastMs }, null, history);
  if (likely.stale) return null;
  let n = 0;
  for (const { pv: [uci] } of likely.lines) {
    if (!isLegalUci(fen, uci)) continue;
    const next = fenAfter(fen, [uci]);
    if (ctx.promises.has(bookKey(next))) continue;
    const m = await ownMove(engine, next, ctx, {
      eff, movetime: INSTANT.moveMs, plies: ctx.plies == null ? null : ctx.plies + 1, history: history && [...history, uci], rng, evaluate: false,
    });
    if (m === STALE) return null;
    if (m) { keep(ctx, next, m); n++; }
  }
  return n;
}

/**
 * One analysis pass.
 * ctx: { fen, history (UCI moves from the start position, or null), userColor, elo (chess.com), scaleOffset,
 *        clockSec (user's), incSec, pressure, predict, plies (null if unknown), book: {enabled, maxPlies},
 *        repertoire: [opening ids for userColor], promises: Map(position key -> premove shown earlier or answer from prepare()),
 *        instant: short searches (config INSTANT) }
 * onPartial(result) receives the same shape as the return value each time more of it is known, so the hint
 * is on the board before the prediction is ready.
 * Returns null when superseded, else:
 * { kind:'own'|'opponent', turn, move, reply, answer, san:{move,reply,answer}, eval, depth, nodes, nps, plan, eff, think,
 *   moveEval: evaluation of the hinted move itself or null, alts: [{uci, san, eval}] other candidates, best first,
 *   fromBook, repertoire: name of the chosen opening the move comes from or null,
 *   premove: {safe, against, checked} or null (opponent's turn only) }
 */
export async function analyze(engine, ctx, onPartial, rng = Math.random) {
  const { fen } = ctx;
  const turn = turnOf(fen);
  const own = turn === ctx.userColor;
  const eff = effectiveElo(ctx.elo, ctx.scaleOffset, ctx.clockSec, ctx.pressure);
  const complexity = complexityOf(fen);
  const byClock = thinkTimeMs(ctx.clockSec, ctx.incSec, eff.pressure, ctx.pressure, complexity, rng);
  const think = ctx.instant ? Math.min(byClock, own ? INSTANT.moveMs : INSTANT.forecastMs) : byClock;
  const followMs = ctx.instant ? INSTANT.moveMs : Math.max(120, Math.round(think / 3));
  const plus = (moves) => (ctx.history ? [...ctx.history, ...moves] : null);
  const pliesAt = (n) => (ctx.plies == null ? null : ctx.plies + n);

  const build = (pv, info) => {
    const sans = uciToSan(fen, pv);
    const top = info.res.lines[0];
    const mine = info.res.lines.find((l) => l.pv[0] === pv[0]);
    return {
      kind: own ? 'own' : 'opponent', turn,
      fromBook: info.fromBook, repertoire: info.repertoire,
      move: sans[0] ? pv[0] : null, reply: sans[1] ? pv[1] : null, answer: sans[2] ? pv[2] : null,
      san: { move: sans[0] || null, reply: sans[1] || null, answer: sans[2] || null },
      eval: top ? whitePov(top, turn) : null,
      moveEval: mine ? whitePov(mine, turn) : null,
      alts: own ? info.res.lines.filter((l) => l !== mine).slice(0, 2).map((l) => ({ uci: l.pv[0], san: uciToSan(fen, [l.pv[0]])[0], eval: whitePov(l, turn) })).filter((a) => a.san) : [],
      depth: top ? top.depth : 0, nodes: top ? top.nodes : 0, nps: top ? top.nps : 0,
      premove: info.premove || null,
      complexity, plan: info.plan, eff, think,
    };
  };
  const partial = (pv, info) => { if (onPartial) onPartial(build(pv, info)); };
  const terminal = (plan) => ({ kind: own ? 'own' : 'opponent', turn, terminal: true, eff, plan, think });
  const promise = (at, m) => keep(ctx, at, m);

  if (own) {
    const first = await ownMove(engine, fen, ctx, {
      eff, movetime: think, plies: ctx.plies, history: ctx.history, rng, onPick: (c) => partial([c.uci], c),
    });
    if (first === STALE) return null;
    if (!first) return hasLegalMove(fen) ? null : terminal(searchPlan(eff.engineElo, think));
    if (!ctx.predict) return build([first.uci], first);

    const afterFirst = fenAfter(fen, [first.uci]);
    let reply = openingReply(afterFirst, ctx, eff, pliesAt(1));
    reply = reply ? reply.uci : first.pv[1];
    if (!reply) {
      const r = await engine.search(afterFirst, { mode: 'full', multiPv: 1, movetime: followMs }, null, plus([first.uci]));
      if (r.stale) return null;
      reply = r.lines[0] && r.lines[0].pv[0];
    }
    if (!reply || !isLegalUci(afterFirst, reply)) return build([first.uci], first);
    partial([first.uci, reply], first);

    const next = fenAfter(afterFirst, [reply]);
    const answer = await ownMove(engine, next, ctx, {
      eff, movetime: followMs, plies: pliesAt(2), history: plus([first.uci, reply]), rng, evaluate: false,
    });
    if (answer === STALE) return null;
    if (!answer) return build([first.uci, reply], first);
    promise(next, answer);
    return build([first.uci, reply, answer.uci], first);
  }

  // Opponent's turn: their likely move at full strength, then our premove at the user's level.
  const opening = openingReply(fen, ctx, eff, ctx.plies);
  const plan = { mode: opening ? (opening.repertoire ? 'repertoire' : 'book') : 'full', multiPv: ctx.predict ? PREMOVE.alternatives + 1 : 1, movetime: opening ? Math.min(think, BOOK_EVAL_MS) : think };
  const info = { res: { lines: [] }, plan, fromBook: !!(opening && opening.fromBook), repertoire: opening ? opening.repertoire : null };
  if (opening) partial([opening.uci], info);
  info.res = await engine.search(fen, { ...plan, mode: 'full' }, null, ctx.history);
  if (info.res.stale) return null;
  const top = info.res.lines[0];
  const theirs = opening ? opening.uci : (top ? top.pv[0] : info.res.bestmove);
  if (!theirs) return hasLegalMove(fen) ? null : terminal(plan);
  if (!isLegalUci(fen, theirs)) return null;
  if (!ctx.predict) return build([theirs], info);
  partial([theirs], info);

  const next = fenAfter(fen, [theirs]);
  const ours = await ownMove(engine, next, ctx, {
    eff, movetime: followMs, plies: pliesAt(1), history: plus([theirs]), rng, evaluate: false,
  });
  if (ours === STALE) return null;
  if (!ours) return build([theirs], info);
  promise(next, ours);
  partial([theirs, ours.uci], info);
  const check = await checkPremove(engine, fen, theirs, ours.uci, info.res.lines, ctx.history);
  if (check === STALE) return null;
  info.premove = check;
  return build([theirs, ours.uci], info);
}
