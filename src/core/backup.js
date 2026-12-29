import { parseGames, sortGames } from './games.js';

const APP = 'WellChess', FORMAT = 1;

/** Everything the user would miss after a reinstall, as one line of text. */
export const makeBackup = ({ settings, games }, date) => JSON.stringify({ app: APP, format: FORMAT, date, settings, games });

/** Text of a backup -> {date, settings, games}, or null when it is something else. settings are checked by the caller (settings.js). */
export function readBackup(text) {
  let b;
  try { b = JSON.parse(String(text).trim()); } catch { return null; }
  if (!b || b.app !== APP || b.format !== FORMAT) return null;
  return { date: typeof b.date === 'string' ? b.date.slice(0, 10) : '', settings: b.settings, games: parseGames(JSON.stringify(b.games)) };
}

/** Games of both lists, newest first; the copy already on this phone wins. */
export const mergeGames = (here, restored) => sortGames([...here, ...restored.filter((g) => !here.some((h) => h.id === g.id))]);
