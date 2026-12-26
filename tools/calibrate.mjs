// Calibrates the low model (engine scale below 1320).
// Phase 1: every level plays the anchor (Stockfish UCI_Elo 1320) directly.
//          Elo = 1320 + 400*log10(s/(1-s)), accepted when the score is between 8% and 92%.
// Phase 2: a level that scored outside that band is measured against the nearest stronger level
//          that has an accepted rating (chain), so its error adds to that level's error.
// Usage:
//   node tools/calibrate.mjs [gamesPerPair=100] [concurrency=14]
//   node tools/calibrate.mjs probe [games] [concurrency] [levels comma list]   (phase 1 only, no file written)
import { readFileSync, writeFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import { spawnEngine } from './node-engine.mjs';
import { lowModelParams } from '../src/core/strength.js';
import { pickLowModel, lineForMove } from '../src/core/select.js';
import { LOW_MODEL } from '../src/config/strength.js';

const args = process.argv.slice(2);
const probe = args[0] === 'probe';
if (probe) args.shift();
const GAMES = +(args[0] || 100);
const CONC = +(args[1] || 14);
const LEVELS = args[2] ? args[2].split(',').map(Number) : [1.0, 0.9, 0.8, 0.7, 0.6, 0.5, 0.4, 0.3, 0.2, 0.1, 0.0];
const ANCHOR = 1320;
const BAND = [0.08, 0.92];
const OPENINGS = [
  [], ['e2e4', 'e7e5'], ['d2d4', 'd7d5'], ['e2e4', 'c7c5'], ['c2c4', 'e7e5'], ['g1f3', 'd7d5'],
  ['e2e4', 'e7e6'], ['d2d4', 'g8f6'], ['e2e4', 'c7c6'], ['b1c3', 'd7d5'],
];

let seed = 12345;
const rng = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

async function moveFor(engine, fen, player) {
  if (player.kind === 'anchor') {
    const r = await engine.search(fen, { mode: 'native', elo: player.elo, multiPv: 4, movetime: 100 });
    return r.bestmove;
  }
  const p = lowModelParams(player.level);
  const r = await engine.search(fen, { mode: 'low', multiPv: p.multiPv, depth: p.depth, movetime: 1000 });
  const l = r.lines.length ? pickLowModel(r.lines, p, rng) : lineForMove(r.lines, r.bestmove);
  return l ? l.pv[0] : r.bestmove;
}

/** Score for player A (1, 0.5, 0). 300 plies without mate = draw. */
async function playGame(a, b, aWhite, opening) {
  const ea = spawnEngine(), eb = spawnEngine();
  try {
    await Promise.all([ea.init(), eb.init()]);
    const g = new Chess();
    for (const m of opening) g.move({ from: m.slice(0, 2), to: m.slice(2, 4) });
    for (let ply = 0; ply < 300 && !g.isGameOver(); ply++) {
      const aMoves = (g.turn() === 'w') === aWhite;
      const mv = await moveFor(aMoves ? ea : eb, g.fen(), aMoves ? a : b);
      if (!mv) break;
      g.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] });
    }
    if (g.isCheckmate()) return (g.turn() === 'w') === aWhite ? 0 : 1;
    return 0.5;
  } finally { ea.kill(); eb.kill(); }
}

async function match(a, b) {
  const jobs = [];
  for (let i = 0; i < GAMES; i++) jobs.push({ aWhite: i % 2 === 0, opening: OPENINGS[Math.floor(i / 2) % OPENINGS.length] });
  const r = { score: 0, games: 0, w: 0, d: 0, l: 0 };
  const worker = async () => {
    while (jobs.length) {
      const j = jobs.shift();
      const s = await playGame(a, b, j.aWhite, j.opening);
      r.score += s; r.games++;
      if (s === 1) r.w++; else if (s === 0) r.l++; else r.d++;
    }
  };
  await Promise.all(Array.from({ length: CONC }, worker));
  return r;
}

const eloDiff = (s) => 400 * Math.log10(s / (1 - s));
const t0 = Date.now();
const anchor = { kind: 'anchor', elo: ANCHOR };
const results = [];

// --resume <file>: reuse phase-1 results saved earlier (tools/calibration-phase1.json) and run phase 2 only.
const resumeAt = process.argv.indexOf('--resume');
const resumed = resumeAt > 0 ? JSON.parse(readFileSync(process.argv[resumeAt + 1], 'utf8')).results : null;

for (const level of LEVELS) {
  const r = resumed ? resumed.find((x) => x.level === level) : await match({ kind: 'low', level }, anchor);
  if (!r) continue;
  const s = r.score / r.games;
  const ok = s >= BAND[0] && s <= BAND[1];
  const row = { level, vs: `UCI_Elo ${ANCHOR}`, ...r, share: +s.toFixed(3), elo: ok ? Math.round(ANCHOR + eloDiff(s)) : null, method: ok ? 'direct' : 'out-of-band' };
  results.push(row);
  console.log(`level ${level.toFixed(2)} vs UCI_Elo ${ANCHOR}: +${r.w} =${r.d} -${r.l}  share ${s.toFixed(3)}  => ${row.elo ?? 'outside band'}`);
}

if (!probe) {
  // Phase 2: chain weak levels to the nearest stronger rated level.
  const sorted = [...results].sort((x, y) => y.level - x.level);
  for (const row of sorted) {
    if (row.elo != null) continue;
    // Nearest stronger rated level (sorted is strongest first, so take the last match).
    const ref = sorted.filter((x) => x.level > row.level && x.elo != null).pop();
    if (!ref) { row.method = 'stronger than anchor band, unrated'; continue; }
    const r = await match({ kind: 'low', level: row.level }, { kind: 'low', level: ref.level });
    const s = Math.min(Math.max(r.score / r.games, 0.5 / r.games), 1 - 0.5 / r.games);
    Object.assign(row, { chain: { vs: `level ${ref.level}`, ...r }, elo: Math.round(ref.elo + eloDiff(s)), method: `chain via level ${ref.level}` });
    console.log(`level ${row.level.toFixed(2)} vs level ${ref.level}: +${r.w} =${r.d} -${r.l}  => ${row.elo}`);
  }
  const out = {
    date: new Date().toISOString(), gamesPerPair: GAMES, model: LOW_MODEL,
    anchor: `Stockfish 19 Lite UCI_Elo ${ANCHOR}, movetime 100 ms`, seconds: Math.round((Date.now() - t0) / 1000), results,
  };
  writeFileSync(new URL('./calibration-result.json', import.meta.url), JSON.stringify(out, null, 2));
  console.log(JSON.stringify(out));
}
