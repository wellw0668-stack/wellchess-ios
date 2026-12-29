// What was learned about the current game, kept for a page reload: iOS sometimes reloads the page mid-game,
// and the starting clock, increment and board side cannot be read again from the middle of a game.
const KEY = 'wellchess:game';
const finiteOrNull = (v) => (Number.isFinite(v) ? v : null);

/** Stored facts if they belong to this game (same path, and the moves continue the stored ones), else null. */
export function restoreGame(raw, path, history) {
  let g;
  try { g = JSON.parse(raw); } catch { return null; }
  if (!g || g.path !== path || !Array.isArray(g.history) || !g.history.length || !g.history.every((m, i) => m === history[i])) return null;
  const side = (v) => (v === 'w' || v === 'b' ? v : null);
  const pool = ['bullet', 'blitz', 'rapid'].includes(g.pool) ? g.pool : null;
  return { baseSec: finiteOrNull(g.baseSec), inc: finiteOrNull(g.inc), bottomByClock: side(g.bottomByClock), side: side(g.side), pool, gameId: finiteOrNull(g.gameId) };
}

export function readStored() { try { return sessionStorage.getItem(KEY); } catch { return null; } }
export function storeGame(g) { try { sessionStorage.setItem(KEY, JSON.stringify(g)); } catch { /* storage disabled */ } }
