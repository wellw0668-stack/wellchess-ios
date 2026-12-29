// Strength model constants. Every number is labelled with where it came from.

// Measured 2026-12-26 from `uci` output of node_modules/stockfish/bin/stockfish-19-lite-single.js:
// "option name UCI_Elo type spin default 1320 min 1320 max 3190".
// Stockfish documents UCI_Elo as anchored to the CCRL rating list (engine scale, not chess.com).
export const ENGINE_ELO_MIN = 1320;
export const ENGINE_ELO_MAX = 3190;

// Slider range shown to the user, in chess.com rating points.
export const UI_ELO_MIN = 400;
export const UI_ELO_MAX = 3000;

// Offset added to a chess.com rating to get the engine-scale rating.
// UNCALIBRATED: no measurement relates chess.com human ratings to the CCRL-anchored scale.
// Calibrate per pool with chess.com Game Review "Game Rating" (see README) and set it in the panel.
export const DEFAULT_SCALE_OFFSET = { bullet: 0, blitz: 0, rapid: 0 };

// Below ENGINE_ELO_MIN the app uses its own weakened selection ("low model"):
// depth-limited MultiPV search, softmax over centipawn loss, plus a random-line blunder chance.
// `level` 0..1 interpolates every knob. LOW_MODEL_CALIBRATION maps level -> measured engine-scale Elo.
// First design (depth 1..6, temperature 260..35 cp, blunder 18%..1.5%) measured far too strong on 2026-12-26:
// level 1.0 beat UCI_Elo 1320 100-0, level 0.0 came out near 960. Widened to reach the 400-1300 range.
export const LOW_MODEL = {
  multiPv: 8,
  depth: [1, 3],          // [level 0, level 1]
  temperatureCp: [600, 110],
  blunderChance: [0.42, 0.06],
};

// level -> engine-scale Elo, measured 2026-12-26 by tools/calibrate.mjs with the LOW_MODEL above
// (raw data: tools/calibration-phase1.json, tools/calibration-result.json; 100 games per match).
// Levels 1.0-0.8: direct matches vs Stockfish 19 Lite UCI_Elo 1320 (movetime 100 ms).
// Levels 0.7-0.0: chained, each vs the next stronger level, so error grows downward
// (roughly +-40 Elo per step at 100 games; the bottom of the table is the least certain).
export const LOW_MODEL_CALIBRATION = {
  measured: true,
  source: '2026-12-26, 100 games per match, anchored to UCI_Elo 1320',
  points: [
    { level: 0.0, elo: 298 },
    { level: 0.1, elo: 326 },
    { level: 0.2, elo: 415 },
    { level: 0.3, elo: 588 },
    { level: 0.4, elo: 591 },
    { level: 0.5, elo: 672 },
    { level: 0.6, elo: 768 },
    { level: 0.7, elo: 789 },
    { level: 0.8, elo: 1019 },
    { level: 0.9, elo: 1173 },
    { level: 1.0, elo: 1282 },
  ],
};

// Time-pressure behaviour. UNCALIBRATED design values, editable in the panel.
export const DEFAULT_PRESSURE = {
  enabled: true,
  thresholdSec: 120,   // pressure starts below this much time on the player's clock
  maxEloDrop: 250,     // Elo removed at 0 seconds; scales with pressure^curve
  curve: 1.4,
  thinkScaleAtZero: 0.25, // search time multiplier at 0 seconds
  minThinkMs: 150,
};

// Search time scaling by position complexity (0 simple .. 1 sharp), plus random spread.
// Design values (uncalibrated). A forced move (one legal reply) uses forcedMs.
export const COMPLEXITY = {
  scale: [0.6, 1.4],   // multiplier at complexity 0 and 1 (0.5 -> x1.0)
  jitter: 0.15,        // +-15 % random spread per hint
  forcedMs: 120,
};

// Normal search time per hint.
export const THINK = {
  untimedMs: 2000,
  minMs: 400,
  maxMs: 3000,
  movesToGo: 40,
  incrementShare: 0.5,
};

// "Instant arrows": the hint after a short search, and answers to the opponent's likely moves prepared on their time.
// Checked 2026-12-28 with UCI_Elo 1400, 1800, 2200, 2600 and 3000 (27-31 positions each, Node on a desktop CPU): the average loss
// of the chosen moves at 100 ms was within the error of the loss at 1000 ms. The low model is depth-limited and was calibrated at 100 ms.
export const INSTANT = {
  moveMs: 100,         // the user's move
  forecastMs: 150,     // the opponent's likely move
  replies: 10,         // opponent moves that get a prepared answer
};

// Live review: search time for the one evaluation stored per position. Design value.
export const REVIEW_MS = 200;

// Threat warning: what the opponent would play if we passed. Design values (uncalibrated).
export const THREAT = {
  minGainCp: 200,      // passing alone costs something, so only a clear gain counts as a threat
  searchMs: 200,
};

// Second arrow on the user's turn. Design value (uncalibrated).
export const ALTERNATIVE = {
  maxLossCp: 150,      // no arrow for a move that is worse than the hint by more than this
};

// Premove safety check on the opponent's turn. Design values (uncalibrated).
export const PREMOVE = {
  alternatives: 3,     // other opponent moves to check
  altWindowCp: 120,    // only moves this close to their best one are considered likely
  maxLossCp: 150,      // the premove is risky if it loses more than this against one of them
  checkMs: 80,         // search time per checked move
};
