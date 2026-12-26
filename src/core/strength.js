import {
  ENGINE_ELO_MIN, ENGINE_ELO_MAX, LOW_MODEL, LOW_MODEL_CALIBRATION, THINK, COMPLEXITY,
} from '../config/strength.js';

export const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const lerp = (a, b, t) => a + (b - a) * t;

/** 0 (no pressure) .. 1 (clock at zero). Null clock means untimed: no pressure. */
export function pressureOf(clockSec, pressure) {
  if (!pressure || !pressure.enabled || clockSec == null || !Number.isFinite(clockSec)) return 0;
  if (clockSec >= pressure.thresholdSec) return 0;
  return clamp(1 - clockSec / pressure.thresholdSec, 0, 1);
}

/** chess.com rating chosen in the panel -> engine-scale rating actually used, after time pressure. */
export function effectiveElo(chessComElo, scaleOffset, clockSec, pressure) {
  const p = pressureOf(clockSec, pressure);
  const drop = p > 0 ? pressure.maxEloDrop * Math.pow(p, pressure.curve) : 0;
  return { engineElo: Math.round(chessComElo + (scaleOffset || 0) - drop), pressure: p, drop: Math.round(drop) };
}

/** Engine-scale Elo below ENGINE_ELO_MIN -> low-model level 0..1 by inverting the calibration table. */
export function lowLevelForElo(elo, calibration = LOW_MODEL_CALIBRATION) {
  const pts = [...calibration.points].sort((a, b) => a.elo - b.elo);
  if (elo <= pts[0].elo) return pts[0].level;
  if (elo >= pts[pts.length - 1].elo) return pts[pts.length - 1].level;
  for (let i = 1; i < pts.length; i++) {
    if (elo <= pts[i].elo) {
      const t = (elo - pts[i - 1].elo) / (pts[i].elo - pts[i - 1].elo);
      return lerp(pts[i - 1].level, pts[i].level, t);
    }
  }
  return 1;
}

export function lowModelParams(level) {
  const t = clamp(level, 0, 1);
  return {
    multiPv: LOW_MODEL.multiPv,
    depth: Math.round(lerp(LOW_MODEL.depth[0], LOW_MODEL.depth[1], t)),
    temperatureCp: lerp(LOW_MODEL.temperatureCp[0], LOW_MODEL.temperatureCp[1], t),
    blunderChance: lerp(LOW_MODEL.blunderChance[0], LOW_MODEL.blunderChance[1], t),
  };
}

/**
 * Search plan for one hint.
 * mode 'native': Stockfish UCI_LimitStrength picks the move (MultiPV>=4 so its line is reported).
 * mode 'low':    full-strength MultiPV search at limited depth, move picked by pickLowModel().
 * mode 'full':   unlimited strength (used for opponent prediction).
 */
export function searchPlan(engineElo, thinkMs) {
  if (engineElo >= ENGINE_ELO_MAX) return { mode: 'full', multiPv: 3, movetime: thinkMs };
  if (engineElo >= ENGINE_ELO_MIN) return { mode: 'native', elo: Math.round(engineElo), multiPv: 4, movetime: thinkMs };
  const level = lowLevelForElo(engineElo);
  const p = lowModelParams(level);
  return { mode: 'low', level, multiPv: p.multiPv, depth: p.depth, movetime: thinkMs, low: p };
}

/**
 * Search time for a hint from the player's clock and increment, scaled by position complexity
 * (0..1, null = forced move), spread randomly when rng is given, shortened under pressure.
 */
export function thinkTimeMs(clockSec, incSec, pressureValue, pressure, complexity = 0.5, rng = null) {
  if (complexity === null) return COMPLEXITY.forcedMs;
  let ms;
  if (clockSec == null || !Number.isFinite(clockSec)) ms = THINK.untimedMs;
  else ms = clamp((clockSec * 1000) / THINK.movesToGo + (incSec || 0) * 1000 * THINK.incrementShare, THINK.minMs, THINK.maxMs);
  ms *= lerp(COMPLEXITY.scale[0], COMPLEXITY.scale[1], clamp(complexity, 0, 1));
  if (rng) ms *= 1 + COMPLEXITY.jitter * (rng() * 2 - 1);
  if (pressureValue > 0 && pressure) {
    ms *= lerp(1, pressure.thinkScaleAtZero, pressureValue);
    ms = Math.max(pressure.minThinkMs, ms);
    if (clockSec != null) ms = Math.min(ms, Math.max(pressure.minThinkMs, clockSec * 1000 * 0.05));
  }
  return Math.round(ms);
}

/** Time control pool from the starting clock in seconds (chess.com pools: bullet <3 min, blitz <10 min). */
export function poolOf(baseSec) {
  if (baseSec == null) return 'rapid';
  if (baseSec < 180) return 'bullet';
  if (baseSec < 600) return 'blitz';
  return 'rapid';
}
