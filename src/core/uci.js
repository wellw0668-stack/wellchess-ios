const MATE_BASE = 100000;

/** Parse a UCI `info` line with a pv. Returns null for lines without pv or with bound scores. */
export function parseInfo(line) {
  if (!line.startsWith('info ') || line.includes(' lowerbound') || line.includes(' upperbound')) return null;
  const pvAt = line.indexOf(' pv ');
  if (pvAt < 0) return null;
  const head = line.slice(5, pvAt).split(/\s+/);
  const out = { depth: 0, multipv: 1, cp: null, mate: null, nodes: 0, nps: 0, pv: line.slice(pvAt + 4).trim().split(/\s+/) };
  for (let i = 0; i < head.length; i++) {
    const k = head[i];
    if (k === 'depth') out.depth = +head[++i];
    else if (k === 'multipv') out.multipv = +head[++i];
    else if (k === 'nodes') out.nodes = +head[++i];
    else if (k === 'nps') out.nps = +head[++i];
    else if (k === 'score') {
      const kind = head[++i];
      const v = +head[++i];
      if (kind === 'cp') out.cp = v; else if (kind === 'mate') out.mate = v;
    }
  }
  if (out.cp == null && out.mate == null) return null;
  if (!out.pv.every(isUciMove)) return null;
  return out;
}

export function parseBestmove(line) {
  const m = /^bestmove (\S+)(?: ponder (\S+))?/.exec(line);
  if (!m) return null;
  return { move: m[1] === '(none)' ? null : m[1], ponder: m[2] || null };
}

export function isUciMove(s) {
  return /^[a-h][1-8][a-h][1-8][qrbn]?$/.test(s);
}

/** Score from side-to-move POV as a single comparable number (mate dominates). */
export function scoreValue(line) {
  if (line.mate != null) return line.mate > 0 ? MATE_BASE - line.mate * 100 : -MATE_BASE - line.mate * 100;
  return line.cp;
}

/** Keep the deepest line per multipv slot. */
export function collectLines(lines) {
  const best = new Map();
  for (const l of lines) {
    const prev = best.get(l.multipv);
    if (!prev || l.depth >= prev.depth) best.set(l.multipv, l);
  }
  return [...best.values()].sort((a, b) => a.multipv - b.multipv);
}

/** White-POV evaluation for the eval bar: {cp} or {mate}. */
export function whitePov(line, turn) {
  const s = turn === 'w' ? 1 : -1;
  return line.mate != null ? { mate: line.mate * s } : { cp: line.cp * s };
}

/** Eval bar fill for white, 0..1, logistic like chess.com's bar. */
export function evalBarFraction(ev) {
  if (!ev) return 0.5;
  if (ev.mate != null) return ev.mate > 0 ? 1 : 0;
  return 1 / (1 + Math.exp(-ev.cp / 250));
}

export function formatEval(ev) {
  if (!ev) return '0.0';
  if (ev.mate != null) return (ev.mate > 0 ? '+M' : '-M') + Math.abs(ev.mate);
  const v = ev.cp / 100;
  return (v > 0 ? '+' : '') + v.toFixed(1);
}
