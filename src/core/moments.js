import { Chess } from 'chess.js';
import { explainMove } from './explain.js';
import { reviewGame } from './review.js';
import { openingName } from './opening.js';
import { uciToSan } from './position.js';

// A game for the review: {id, side, played: [SAN], history: [UCI], fens: [before the first move and after each], evals: [per position], review, opening}.

export function makeGame({ id = null, side, played, history, fens }, evals) {
  const game = { id, side, played, history, fens, evals, opening: openingName(played) };
  game.review = reviewGame(played, evals, game);
  return game;
}

const described = (fen, uci) => ({ uci, san: uciToSan(fen, [uci])[0], reasons: explainMove(fen, uci) });

/** The engine's move instead of the one played at `ply`, or null when it was the same or is unknown. */
export function betterMove(game, ply) {
  const ev = ply > 0 && game.evals[ply - 1];
  return ev && ev.best && ev.best !== game.history[ply - 1] ? described(game.fens[ply - 1], ev.best) : null;
}

/** What the review knows about the position after `ply` moves. next: engine's move there; played: the move of the game there. */
export function positionView(game, ply) {
  const ev = game.evals[ply] || null;
  const move = game.review.moves.find((m) => m.ply === ply) || null;
  return {
    ply, ev, move, fen: game.fens[ply], last: ply ? game.history[ply - 1] : null,
    better: move && move.mark && move.mark !== '!!' ? betterMove(game, ply) : null,
    next: ev && ev.best ? described(game.fens[ply], ev.best) : null,
    played: game.history[ply] || null,
  };
}

/** Arrows for a reviewed position: the best move in white, the played one in grey when it differs. */
export function viewArrows(view) {
  const out = [];
  if (view.next) out.push({ uci: view.next.uci, kind: 'move', label: null });
  if (view.played && (!view.next || view.next.uci !== view.played)) out.push({ uci: view.played, kind: 'played', label: null });
  return out;
}

export const viewMark = (view) => (view.move && view.move.mark && view.last ? { sq: view.last.slice(2, 4), text: view.move.mark } : null);

/** The mistake of `side` that cost the most chances, or null. moves: review.moves. */
export const costliest = (moves, side) => moves.filter((m) => m.side === side && m.mark && m.mark !== '!!').reduce((a, m) => (!a || m.drop > a.drop ? m : a), null);

/** The n most telling moments in game order: brilliant moves, then the largest losses. */
export function topMoments(marked, n) {
  const weight = (m) => (m.mark === '!!' ? Infinity : m.drop);
  const kept = new Set([...marked].sort((a, b) => (weight(b) === weight(a) ? 0 : weight(b) - weight(a))).slice(0, n));
  return marked.filter((m) => kept.has(m));
}

/** Compact text of a game for the journal: moves and one "score,best" per position. */
export function packGame(game) {
  return {
    uci: game.history.join(' '),
    ev: game.evals.map((e) => (e ? `${e.mate != null ? `#${e.mate}` : e.cp}${e.best ? `,${e.best}` : ''}` : '')).join(' '),
  };
}

// Replaying a journal game costs tens of milliseconds on a phone. Entries never change, a new one is made instead, so the entry object is the key.
export const memo = (compute) => {
  const cache = new WeakMap();
  return (entry) => { if (!cache.has(entry)) cache.set(entry, compute(entry)); return cache.get(entry); };
};

/** Runs step(entry) over the journal without blocking the page: a pause after every entry. Stops when keep() turns false. Returns whether it finished. */
export async function eachGame(games, step, keep = () => true, onStep = null) {
  for (const [i, entry] of games.entries()) {
    const t = performance.now();
    step(entry);
    if (performance.now() - t < 2) continue; // it was remembered
    if (onStep) onStep(i + 1, games.length);
    await new Promise((r) => setTimeout(r, 0));
    if (!keep()) return false;
  }
  return true;
}

/** Journal entry -> game, or null when the entry has no moves (made before 1.3) or is damaged. */
export const unpackGame = memo((entry) => {
  if (typeof entry.uci !== 'string' || typeof entry.ev !== 'string' || !entry.uci) return null;
  const history = entry.uci.split(' ');
  const g = new Chess();
  const fens = [g.fen()], played = [];
  try {
    for (const u of history) {
      const mv = g.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
      played.push(mv.san);
      fens.push(mv.after);
    }
  } catch { return null; }
  const parts = entry.ev.split(' ');
  if (parts.length !== fens.length) return null;
  const evals = parts.map((p) => {
    const m = /^(#?)(-?\d+)(?:,([a-h][1-8][a-h][1-8][qrbn]?))?$/.exec(p);
    if (!m) return undefined;
    return { ...(m[1] ? { mate: +m[2] } : { cp: +m[2] }), ...(m[3] ? { best: m[3] } : {}) };
  });
  return makeGame({ id: entry.id, side: entry.side, played, history, fens }, evals);
});
