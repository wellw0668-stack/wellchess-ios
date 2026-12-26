import { scoreValue } from './uci.js';

/**
 * Low-model move choice from MultiPV lines (side-to-move POV scores).
 * Softmax over centipawn loss with `temperatureCp`; with probability `blunderChance`
 * picks uniformly among all lines instead. Loss is capped so a mate score does not
 * collapse every alternative to zero probability.
 */
export function pickLowModel(lines, params, rng = Math.random) {
  if (!lines.length) return null;
  if (lines.length === 1) return lines[0];
  if (rng() < params.blunderChance) return lines[Math.floor(rng() * lines.length) % lines.length];
  const best = scoreValue(lines[0]);
  const weights = lines.map((l) => {
    const loss = Math.min(1500, Math.max(0, best - scoreValue(l)));
    return Math.exp(-loss / params.temperatureCp);
  });
  const total = weights.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < lines.length; i++) {
    r -= weights[i];
    if (r <= 0) return lines[i];
  }
  return lines[lines.length - 1];
}

/** Line whose first move is `move`, or a one-move stub if the engine did not report it. */
export function lineForMove(lines, move) {
  return lines.find((l) => l.pv[0] === move) || (move ? { pv: [move], cp: null, mate: null, depth: 0, multipv: 0 } : null);
}
