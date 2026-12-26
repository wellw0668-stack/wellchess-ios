const PIECE = { K: 'king', Q: 'queen', R: 'rook', B: 'bishop', N: 'knight' };

/** SAN as an English phrase for the speech synthesizer: "Nxf7+" -> "knight takes F 7, check". */
export function spokenMove(san) {
  const end = san.endsWith('#') ? ', checkmate' : san.endsWith('+') ? ', check' : '';
  if (san.startsWith('O-O-O')) return `castle queenside${end}`;
  if (san.startsWith('O-O')) return `castle kingside${end}`;
  const m = /^([KQRBN])?([a-h])?([1-8])?(x)?([a-h])([1-8])(?:=([QRBN]))?/.exec(san);
  if (!m) return san;
  // Capital file letters are read as letters; a lone "a" would be read as an article.
  const from = [m[2] && m[2].toUpperCase(), m[3]].filter(Boolean).join(' ');
  const words = [m[1] ? PIECE[m[1]] : m[4] ? 'pawn' : '', from, m[4] ? 'takes' : from ? 'to' : '', m[5].toUpperCase(), m[6]];
  return words.filter(Boolean).join(' ') + (m[7] ? `, promote to ${PIECE[m[7]]}` : '') + end;
}
