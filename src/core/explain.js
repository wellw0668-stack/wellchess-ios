import { Chess } from 'chess.js';
import { VALUE, PIECE_NAME, attackersOf, boardOf, exchange, kingOf, linesOf, other, targetsOf } from './tactics.js';

const CENTRE = ['d4', 'e4', 'd5', 'e5'];
const HOME = { n: { w: ['b1', 'g1'], b: ['b8', 'g8'] }, b: { w: ['c1', 'f1'], b: ['c8', 'f8'] } };
const list = (names) => (names.length < 3 ? names.join(' and ') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`);
const the = (board, sq) => `the ${PIECE_NAME[board.get(sq).type]}`;

/** Is the piece on `sq` lost if the other side is to move? */
const hangs = (board, sq) => exchange(board, sq, other(board.get(sq).color)) > 0;

function fileState(board, sq, color) {
  const pawns = [...board].filter(([s, p]) => p.type === 'p' && s[0] === sq[0]).map(([, p]) => p.color);
  return !pawns.length ? 'open' : pawns.includes(color) ? null : 'half-open';
}

function isPassed(board, sq, color) {
  const f = sq.charCodeAt(0), r = +sq[1];
  return ![...board].some(([s, p]) => p.type === 'p' && p.color !== color && Math.abs(s.charCodeAt(0) - f) <= 1 && (color === 'w' ? +s[1] > r : +s[1] < r));
}

/**
 * Plain-English reasons for a move, strongest first, at most two.
 * line: engine score of the move ({cp, mate}, side to move's view) or null; threat: {uci, san} the opponent has now, or null;
 * planned: the move belongs to a chosen opening, so material given up is a known sacrifice.
 * Every reason is a fact checked on the board; a quiet move without one returns [].
 */
export function explainMove(fen, uci, { line = null, threat = null, plies = null, planned = false } = {}) {
  const game = new Chess(fen);
  const legal = game.moves().length;
  let mv;
  try { mv = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return []; }
  if (mv.san.endsWith('#')) return ['Checkmate'];
  const me = mv.color, foe = other(me), to = mv.to;
  const before = boardOf(fen), after = boardOf(mv.after);
  const out = [];
  const say = (weight, text) => out.push({ weight, text });

  if (line && line.mate > 0) say(100, `Forces mate in ${line.mate}`);
  if (legal === 1) say(95, 'The only legal move');

  if (threat && threat.san.endsWith('#')) {
    const replies = new Chess(mv.after);
    let mates = false;
    try { mates = replies.move({ from: threat.uci.slice(0, 2), to: threat.uci.slice(2, 4), promotion: threat.uci[4] }).san.endsWith('#'); } catch { /* no longer possible */ }
    if (!mates) say(92, `Stops ${threat.san}`);
  }

  const king = kingOf(after, foe);
  const checkers = attackersOf(after, king, me);
  const attacked = targetsOf(after, to);
  const safe = !hangs(after, to); // the moved piece cannot be won

  if (mv.promotion) say(90, `Promotes to a ${PIECE_NAME[mv.promotion]}`);

  // Captures and sacrifices, by the exchange on the target square.
  const captured = mv.captured && VALUE[mv.captured];
  const net = (captured || 0) - (safe ? 0 : exchange(after, to, foe));
  if (captured) {
    if (net >= captured && captured >= 1) say(60 + captured * 3, mv.captured === 'p' ? 'Wins a pawn' : `Wins a ${PIECE_NAME[mv.captured]}`);
    else if (net === 2) say(66, 'Wins the exchange');
    else if (net > 0) say(62 + net, `Wins material (+${net})`);
    else if (net === 0) say(30, mv.captured === mv.piece ? `Trades ${PIECE_NAME[mv.piece]}s` : `Trades the ${PIECE_NAME[mv.piece]} for a ${PIECE_NAME[mv.captured]}`);
  }
  if (net <= -2 && (planned || (line && (line.mate > 0 || line.cp > -50)))) say(85, `Sacrifices the ${PIECE_NAME[mv.piece]}${captured ? ` for a ${PIECE_NAME[mv.captured]}` : ''}`);

  // Fork: at least two targets that are the king, worth more than the attacker, or undefended.
  const prey = attacked.filter((s) => {
    const p = after.get(s);
    return p.type === 'k' || VALUE[p.type] > VALUE[after.get(to).type] || (p.type !== 'p' && !attackersOf(after, s, foe).length);
  }).sort((a, b) => VALUE[after.get(b).type] - VALUE[after.get(a).type]);
  const fork = safe && prey.length >= 2;
  if (fork) say(80, `Forks ${list(prey.slice(0, 3).map((s) => PIECE_NAME[after.get(s).type]))}`);

  if (checkers.length > 1) say(78, 'Double check');
  else if (checkers.length && !checkers.includes(to) && !mv.isKingsideCastle() && !mv.isQueensideCastle()) say(76, 'Discovered check');
  else if (checkers.length) say(fork ? 20 : 45, 'Check');

  if (safe) {
    const known = linesOf(before.has(mv.from) ? before : after, mv.from).map((l) => l.front + l.back);
    for (const l of linesOf(after, to)) {
      if (known.includes(l.front + l.back)) continue;
      if (l.kind === 'pin') say(58, `Pins ${the(after, l.front)} to ${the(after, l.back)}`);
      else if (!fork) say(70, `Skewers ${the(after, l.front)} and ${the(after, l.back)}`);
    }
  }

  // Own pieces that were hanging and no longer are.
  if (!checkers.length || safe) {
    if (!captured && mv.piece !== 'k' && mv.piece !== 'p' && hangs(before, mv.from) && safe) say(55, `Saves the ${PIECE_NAME[mv.piece]}`);
    const saved = [...before].filter(([s, p]) => p.color === me && s !== mv.from && p.type !== 'k' && after.has(s) && after.get(s).color === me && hangs(before, s) && !hangs(after, s) && !(captured && attackersOf(before, s, foe).includes(to)))
      .sort((a, b) => VALUE[b[1].type] - VALUE[a[1].type])[0];
    if (saved) say(48 + VALUE[saved[1].type], `Protects the ${PIECE_NAME[saved[1].type]} on ${saved[0]}`);
  }

  if (!fork && safe && !checkers.length) {
    const hit = prey[0];
    const already = hit && before.has(hit) && attackersOf(before, hit, me).includes(mv.from);
    if (hit && !already) say(40 + VALUE[after.get(hit).type], `Attacks ${the(after, hit)} on ${hit}`);
  }

  if (mv.isKingsideCastle() || mv.isQueensideCastle()) say(50, 'Castles: the king gets safe');
  if (mv.piece === 'p' && !mv.promotion && isPassed(after, to, me) && (me === 'w' ? +to[1] >= 5 : +to[1] <= 4)) say(38, 'Pushes the passed pawn');
  if (mv.piece === 'r') {
    const now = fileState(after, to, me);
    if (now && now !== fileState(before, mv.from, me) && to[0] !== mv.from[0]) say(25, `Takes the ${now} ${to[0]}-file`);
  }
  if (plies == null ? +fen.split(' ')[5] <= 12 : plies < 24) {
    if (HOME[mv.piece] && HOME[mv.piece][me].includes(mv.from)) say(22, `Develops the ${PIECE_NAME[mv.piece]}`);
    if (mv.piece === 'p' && CENTRE.includes(to) && !captured) say(24, 'Takes space in the centre');
  }

  const seen = new Set();
  return out.sort((a, b) => b.weight - a.weight).filter((r) => !seen.has(r.text) && seen.add(r.text)).slice(0, 2).map((r) => r.text);
}

/** Name of the piece that moves, for hints that do not give the move away. */
export function pieceAt(fen, sq) {
  const p = boardOf(fen).get(sq);
  return p ? PIECE_NAME[p.type] : null;
}

/** Sound sacrifice: gives up at least two pawns' worth on the target square. */
const known = new Map(); // the live review asks about the same moves after every new evaluation
export function isSacrifice(fen, uci) {
  const key = `${fen}|${uci}`;
  if (!known.has(key)) {
    if (known.size > 2000) known.clear();
    known.set(key, sacrifice(fen, uci));
  }
  return known.get(key);
}

function sacrifice(fen, uci) {
  const game = new Chess(fen);
  let mv;
  try { mv = game.move({ from: uci.slice(0, 2), to: uci.slice(2, 4), promotion: uci[4] }); } catch { return false; }
  const after = boardOf(mv.after);
  return (mv.captured ? VALUE[mv.captured] : 0) - exchange(after, mv.to, other(mv.color)) <= -2;
}
