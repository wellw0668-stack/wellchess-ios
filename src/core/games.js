// Journal of reviewed games: accuracy per game, newest first. Kept in the page's localStorage.
const KEY = 'wellchess:games';
const LIMIT = 30;
const MIN_PLIES = 10; // shorter games say nothing about accuracy

const valid = (g) => g && Number.isFinite(g.id) && (g.side === 'w' || g.side === 'b') && Number.isFinite(g.own) && Number.isFinite(g.opp) && Number.isFinite(g.plies);

export function parseGames(raw) {
  try { const a = JSON.parse(raw); return Array.isArray(a) ? a.filter(valid) : []; } catch { return []; }
}

/** Add or update the game `id`. An unfinished or too short review leaves the list as it is. */
export function recordGame(games, id, side, review) {
  const plies = review.moves.length;
  if (review.pending || plies < MIN_PLIES) return games;
  const own = review.accuracy[side], opp = review.accuracy[side === 'w' ? 'b' : 'w'];
  return [{ id, side, own, opp, plies }, ...games.filter((g) => g.id !== id)].sort((a, b) => b.id - a.id).slice(0, LIMIT);
}

export const averageAccuracy = (games) => (games.length ? games.reduce((a, g) => a + g.own, 0) / games.length : null);

export function loadGames() { try { return parseGames(localStorage.getItem(KEY)); } catch { return []; } }
export function saveGames(games) { try { localStorage.setItem(KEY, JSON.stringify(games)); } catch { /* storage disabled */ } }
