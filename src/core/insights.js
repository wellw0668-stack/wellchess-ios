import { boardOf } from './tactics.js';
import { moveAccuracy } from './review.js';
import { betterMove, unpackGame } from './moments.js';

const OPENING_PLIES = 20;
const ENDGAME_PIECES = 6; // queens, rooks, bishops and knights of both sides together, as lichess divides games
export const PHASES = [['opening', 'Opening'], ['middle', 'Middlegame'], ['end', 'Endgame']];

export function phaseOf(fen, ply) {
  let pieces = 0;
  for (const p of boardOf(fen).values()) if (p.type !== 'p' && p.type !== 'k') pieces++;
  return pieces <= ENDGAME_PIECES ? 'end' : ply <= OPENING_PLIES ? 'opening' : 'middle';
}

// First words of explainMove() reasons -> what was missed.
const THEMES = [[/^(Checkmate|Forces mate)/, 'Mate'], [/^Stops /, 'A mate threat'], [/^Forks/, 'Forks'], [/^(Pins|Skewers)/, 'Pins and skewers'], [/^(Double|Discovered) check/, 'Discovered checks'],
  [/^(Wins|Promotes)/, 'Winning material'], [/^(Saves|Protects)/, 'Pieces under attack'], [/^Sacrifices/, 'Sacrifices']];

const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
const group = (map, key, v) => { if (!map.has(key)) map.set(key, []); map.get(key).push(v); };

const facts = new WeakMap(); // journal entry -> what it adds to the totals

/** What one game adds: {side, opening, moves: [{phase, accuracy, mistake, theme}]} or null for an entry without moves. Remembered per entry. */
export function factsOf(entry) {
  if (facts.has(entry)) return facts.get(entry);
  const game = unpackGame(entry);
  const out = game && {
    side: game.side, opening: game.opening ? game.opening.split(':')[0] : null,
    moves: game.review.moves.filter((m) => m.side === game.side).map((m) => {
      const mistake = m.mark === '?' || m.mark === '??';
      const better = mistake && betterMove(game, m.ply);
      const theme = better && better.reasons.map((r) => THEMES.find(([re]) => re.test(r))).find(Boolean);
      return { phase: phaseOf(game.fens[m.ply - 1], m.ply), accuracy: moveAccuracy(m.drop), mistake, theme: theme ? theme[1] : null };
    }),
  };
  facts.set(entry, out);
  return out;
}

/**
 * Patterns over the journal. games: entries, newest first.
 * Returns {games: number with moves, trend: [{id, own, spar: practice game}] oldest first, phases: {opening, middle, end: {accuracy, mistakes}}, sides: {w, b: {accuracy, games}},
 * openings: [{name, games, accuracy}], missed: [{name, count}], mistakes: total ? and ??}.
 */
export function insights(games) {
  const known = games.map((entry) => ({ entry, f: factsOf(entry) })).filter((x) => x.f);
  const moves = known.flatMap((x) => x.f.moves), bad = moves.filter((m) => m.mistake);
  const openings = new Map(), missed = new Map();
  for (const { entry, f } of known) if (f.opening) group(openings, f.opening, entry.own);
  for (const m of bad) if (m.theme) missed.set(m.theme, (missed.get(m.theme) || 0) + 1);
  const ofSide = (side) => { const own = known.filter((x) => x.f.side === side).map((x) => x.entry.own); return { accuracy: mean(own), games: own.length }; };
  return {
    games: known.length, mistakes: bad.length,
    trend: games.map((g) => ({ id: g.id, own: g.own, spar: !!g.spar })).reverse(),
    phases: Object.fromEntries(PHASES.map(([k]) => [k, { accuracy: mean(moves.filter((m) => m.phase === k).map((m) => m.accuracy)), mistakes: bad.filter((m) => m.phase === k).length }])),
    sides: { w: ofSide('w'), b: ofSide('b') },
    openings: [...openings].map(([name, a]) => ({ name, games: a.length, accuracy: mean(a) })).sort((a, b) => b.games - a.games || b.accuracy - a.accuracy).slice(0, 5),
    missed: [...missed].map(([name, count]) => ({ name, count })).sort((a, b) => b.count - a.count).slice(0, 4),
  };
}
