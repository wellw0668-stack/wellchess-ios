const NAG = { '!!': '$3', '?!': '$6', '?': '$2', '??': '$4' };

/** [%eval] value as lichess and chess.com analysis read it: pawns from White's side, or #N for a mate. */
const evalTag = (ev) => (ev.mate != null ? `#${ev.mate}` : (ev.cp / 100).toFixed(2));

/**
 * PGN with move marks and evaluations.
 * sans: moves; review: reviewGame() result or null; info: {date: Date, side: 'w' | 'b' | null, opening, result}.
 */
export function buildPgn(sans, review, { date = new Date(), side = null, opening = null, result = '*' } = {}) {
  const two = (n) => String(n).padStart(2, '0');
  const tags = [['Event', 'chess.com game'], ['Site', 'https://www.chess.com'], ['Date', `${date.getFullYear()}.${two(date.getMonth() + 1)}.${two(date.getDate())}`],
    ['Round', '-'], ['White', side === 'w' ? 'Me' : 'Opponent'], ['Black', side === 'b' ? 'Me' : 'Opponent'], ['Result', result]];
  if (!side) { tags[4][1] = 'White'; tags[5][1] = 'Black'; }
  if (opening) tags.push(['Opening', opening]);
  tags.push(['Annotator', 'WellChess']);
  const moves = new Map(((review && review.moves) || []).map((m) => [m.ply, m]));
  const points = new Map(((review && review.points) || []).map((p) => [p.ply, p]));
  const words = [];
  let afterComment = true; // Black's move needs its number again after a comment
  sans.forEach((san, i) => {
    const ply = i + 1;
    if (ply % 2) words.push(`${(ply + 1) / 2}.`); else if (afterComment) words.push(`${ply / 2}...`);
    words.push(san);
    const m = moves.get(ply), p = points.get(ply);
    if (m && NAG[m.mark]) words.push(NAG[m.mark]);
    afterComment = !!(p && !san.endsWith('#'));
    if (afterComment) words.push(`{ [%eval ${evalTag(p.ev)}] }`);
  });
  words.push(result);
  const lines = [''];
  for (const w of words) {
    const last = lines.length - 1;
    if (lines[last] && lines[last].length + w.length + 1 > 80) lines.push(w); else lines[last] += (lines[last] ? ' ' : '') + w;
  }
  return `${tags.map(([k, v]) => `[${k} "${String(v).replace(/["\\]/g, '')}"]`).join('\n')}\n\n${lines.join('\n')}\n`;
}

/** Result tag of a finished position, '*' when the board does not tell (resignation, flag fall). */
export function resultOf(terminal) {
  if (!terminal) return '*';
  return terminal.mate != null ? (terminal.mate > 0 ? '1-0' : '0-1') : '1/2-1/2';
}
