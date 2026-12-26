import { effectiveElo, searchPlan, thinkTimeMs } from './strength.js';
import { pickLowModel, lineForMove } from './select.js';
import { whitePov } from './uci.js';
import { fenAfter, isLegalUci, uciToSan, turnOf, complexityOf } from './position.js';
import { bookMoves, bookDepth, pickBook } from './book.js';
import { repertoireMoves, pickWeighted } from './repertoire.js';

const BOOK_EVAL_MS = 500; // short search used only for the eval bar while the book plays

/** Extend `pv` with the chosen openings' moves, then the most popular book replies, while either has the position. */
function extendFromBook(fen, pv, need, repIds = null, bookOn = true) {
  const out = pv.slice();
  while (out.length < need) {
    const at = fenAfter(fen, out);
    const next = repertoireMoves(at, repIds)[0] || (bookOn ? bookMoves(at)[0] : null);
    if (!next) break;
    out.push(next.uci);
  }
  return out;
}

/**
 * One analysis pass.
 * ctx: { fen, userColor, elo (chess.com), scaleOffset, clockSec (user's), incSec, pressure, predict,
 *        plies (null if unknown), book: {enabled, maxPlies}, repertoire: [opening ids for userColor] }
 * Returns null when superseded, else:
 * { kind:'own'|'opponent', turn, move, reply, answer, san:{move,reply,answer}, eval, depth, nodes, nps, plan, eff, think, fromBook,
 *   repertoire: name of the chosen opening the move comes from, or null }
 */
export async function analyze(engine, ctx, onProgress, rng = Math.random) {
  const turn = turnOf(ctx.fen);
  const own = turn === ctx.userColor;
  const need = own ? 3 : 2; // own: hint, opponent reply, our premove. opponent: their move, our premove.
  const eff = effectiveElo(ctx.elo, ctx.scaleOffset, ctx.clockSec, ctx.pressure);
  const complexity = complexityOf(ctx.fen);
  const think = thinkTimeMs(ctx.clockSec, ctx.incSec, eff.pressure, ctx.pressure, complexity, rng);

  // Openings the user chose for this side come first, without the rating-based depth limit; then the general book.
  const repIds = ctx.repertoire && ctx.repertoire.length ? ctx.repertoire : null;
  const rep = repertoireMoves(ctx.fen, repIds);
  const book = ctx.book && ctx.book.enabled ? bookMoves(ctx.fen) : [];
  const bookAllowed = book.length > 0 && (ctx.plies == null || ctx.plies < bookDepth(eff.engineElo, ctx.book.maxPlies));
  let repertoire = null;

  let plan, res, pv;
  if (rep.length || bookAllowed) {
    let first;
    if (rep.length) { first = own ? pickWeighted(rep, rng) : rep[0]; repertoire = first.names.join(' / '); }
    else first = own ? pickBook(book, eff.engineElo, rng) : book[0];
    pv = extendFromBook(ctx.fen, [first.uci], need, repIds, bookAllowed);
    plan = { mode: rep.length ? 'repertoire' : 'book', multiPv: 1, movetime: Math.min(think, BOOK_EVAL_MS) };
    res = await engine.search(ctx.fen, { mode: 'full', multiPv: 1, movetime: plan.movetime }, onProgress);
    if (res.stale) return null;
  } else {
    plan = own ? searchPlan(eff.engineElo, think) : { mode: 'full', multiPv: 1, movetime: think };
    res = await engine.search(ctx.fen, plan, onProgress);
    if (res.stale) return null;
    if (!res.lines.length && !res.bestmove) return { kind: own ? 'own' : 'opponent', turn, terminal: true, eff, plan, think };

    let chosen;
    if (!own || plan.mode === 'full') chosen = res.lines[0] || lineForMove(res.lines, res.bestmove);
    else if (plan.mode === 'native') chosen = lineForMove(res.lines, res.bestmove);
    else chosen = pickLowModel(res.lines, plan.low, rng);
    if (!chosen || !chosen.pv[0] || !isLegalUci(ctx.fen, chosen.pv[0])) return null;
    pv = chosen.pv.slice(0, need);
  }

  if (ctx.predict && pv.length < need) {
    const base = fenAfter(ctx.fen, pv);
    const follow = await engine.search(base, { mode: 'full', multiPv: 1, movetime: Math.max(120, Math.round(think / 3)) });
    if (follow.stale) return null;
    if (follow.lines[0]) pv = pv.concat(follow.lines[0].pv).slice(0, need);
  }
  const sans = uciToSan(ctx.fen, pv);
  pv = pv.slice(0, sans.length);

  const top = res.lines[0];
  const out = {
    kind: own ? 'own' : 'opponent',
    turn,
    fromBook: !repertoire && bookAllowed,
    repertoire,
    move: pv[0] || null,
    reply: pv[1] || null,
    answer: own ? pv[2] || null : null,
    san: { move: sans[0] || null, reply: sans[1] || null, answer: own ? sans[2] || null : null },
    eval: top ? whitePov(top, turn) : null,
    depth: top ? top.depth : 0,
    nodes: top ? top.nodes : 0,
    nps: top ? top.nps : 0,
    complexity,
    plan, eff, think,
  };
  if (!ctx.predict) { out.reply = null; out.answer = null; out.san.reply = null; out.san.answer = null; }
  return out;
}
