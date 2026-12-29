import { memo, unpackGame } from './moments.js';
import { winChance } from './review.js';

// Openings of the user's own games as a tree of positions. Transpositions meet: a position is known by its board, side to move, castling and en passant.
export const OPENING_PLIES = 24;
// A weak spot: the same move in at least this many games, giving away at least this many points of winning chances. Design values.
const WEAK_GAMES = 2, WEAK_LOSS = 4, WEAK_MAX = 3;

const keyOf = (fen) => fen.split(' ').slice(0, 4).join(' ');
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);

/** First moves of a journal game: [{key, fen, uci, san, mover, chance: the user's winning chance after the move, lost: what the move gave away, best: engine's move there}]. */
export const openingSteps = memo((entry) => {
  const g = unpackGame(entry);
  if (!g) return [];
  const drops = new Map(g.review.moves.map((m) => [m.ply, m.drop]));
  return g.history.slice(0, OPENING_PLIES).map((uci, i) => {
    const after = g.evals[i + 1], win = after ? winChance(after) : null;
    return {
      key: keyOf(g.fens[i]), fen: g.fens[i], uci, san: g.played[i], mover: i % 2 ? 'b' : 'w',
      chance: win == null ? null : g.side === 'w' ? win : 100 - win,
      lost: drops.get(i + 1) ?? null, best: (g.evals[i] && g.evals[i].best) || null,
    };
  });
});

/** Practice games often start from the same position and would count it twice, so only games on the site are used. */
export const siteGames = (entries) => entries.filter((e) => !e.spar && e.uci);

const known = (list) => list.filter((v) => v != null);

/** What happened in position `fen` in the user's games with `side`: {games, best: engine's move or null, moves: [{uci, san, games, chance, lost}] most played first}. */
export function explore(entries, side, fen) {
  const key = keyOf(fen), moves = new Map();
  let games = 0, best = null;
  for (const entry of siteGames(entries)) {
    if (entry.side !== side) continue;
    const step = openingSteps(entry).find((s) => s.key === key);
    if (!step) continue;
    games++;
    best = best || step.best; // the newest game that knows it
    if (!moves.has(step.uci)) moves.set(step.uci, []);
    moves.get(step.uci).push(step);
  }
  return {
    games, best,
    moves: [...moves.values()].map((a) => ({ uci: a[0].uci, san: a[0].san, games: a.length, chance: mean(known(a.map((s) => s.chance))), lost: mean(known(a.map((s) => s.lost))) }))
      .sort((a, b) => b.games - a.games || b.chance - a.chance),
  };
}

/** The costly move the user usually plays in `fen`: {san, uci, games, lost} or null. Entry `current`, the game being played, is left out. */
export function habitAt(entries, side, fen, current = null) {
  const top = explore(entries.filter((e) => e.id !== current), side, fen).moves[0];
  return top && top.games >= WEAK_GAMES && top.lost >= WEAK_LOSS ? top : null;
}

/** Opening moves the user repeats although they cost chances: [{side, path: moves before it, fen, uci, san, best, games, lost}], the most expensive first. */
export function weakSpots(entries) {
  const spots = new Map();
  for (const entry of siteGames(entries)) {
    const steps = openingSteps(entry), counted = new Set();
    steps.forEach((s, i) => {
      const id = `${entry.side} ${s.key} ${s.uci}`;
      if (s.mover !== entry.side || s.lost == null || counted.has(id)) return;
      counted.add(id); // a repeated position counts once per game
      if (!spots.has(id)) spots.set(id, { side: entry.side, path: steps.slice(0, i).map((x) => x.uci), fen: s.fen, uci: s.uci, san: s.san, best: null, losses: [] });
      const spot = spots.get(id);
      spot.best = spot.best || s.best;
      spot.losses.push(s.lost);
    });
  }
  return [...spots.values()].map(({ losses, ...s }) => ({ ...s, games: losses.length, lost: mean(losses) }))
    .filter((s) => s.games >= WEAK_GAMES && s.lost >= WEAK_LOSS && s.best && s.best !== s.uci)
    .sort((a, b) => b.games * b.lost - a.games * a.lost).slice(0, WEAK_MAX);
}
