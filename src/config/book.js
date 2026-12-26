// Opening book: mainstream lines of standard opening theory, written as SAN.
// Every line is replayed with chess.js at load and in tests (tests/core.test.mjs), so an illegal
// line fails the build instead of reaching the board.
// `w` is a relative popularity weight. These are design values, not measured frequencies.
// Positions are keyed by FEN, so transpositions between lines merge automatically.
export const BOOK_LINES = [
  // 1.e4 e5
  { w: 10, san: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6' },       // Ruy Lopez, Closed
  { w: 3,  san: 'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6' },          // Ruy Lopez, Berlin
  { w: 9,  san: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O' },               // Italian, Giuoco Pianissimo
  { w: 5,  san: 'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O Re1 d6' },              // Italian, quiet
  { w: 2,  san: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6' },            // Two Knights, Ng5
  { w: 4,  san: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nf6 Nxc6 bxc6 e5 Qe7' },          // Scotch
  { w: 2,  san: 'e4 e5 Nf3 Nc6 Nc3 Nf6 Bb5 Bb4 O-O O-O d3 d6' },              // Four Knights
  { w: 3,  san: 'e4 e5 Nf3 Nf6 Nxe5 d6 Nf3 Nxe4 d4 d5 Bd3 Nc6' },             // Petrov
  { w: 2,  san: 'e4 e5 Nf3 d6 d4 Nf6 Nc3 Nbd7 Bc4 Be7 O-O O-O' },             // Philidor
  { w: 1,  san: 'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5 Nf6' },                       // King's Gambit
  // 1.e4 c5
  { w: 8,  san: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6' },      // Najdorf, English Attack
  { w: 3,  san: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 Be3 Bg7 f3 O-O' },      // Dragon
  { w: 4,  san: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 Ndb5 d6 Bg5 a6' },     // Sveshnikov
  { w: 4,  san: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 Nc3 Qc7 Be3 a6' },             // Taimanov
  { w: 2,  san: 'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7 O-O Nc6 c3 Nf6' },          // Moscow
  { w: 3,  san: 'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3 Nc6 cxd4 d6' },              // Alapin
  { w: 2,  san: 'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 d3 d6 f4 e6' },                  // Closed Sicilian
  // 1.e4 others
  { w: 4,  san: 'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7 Bxe7 Qxe7' },            // French, Classical
  { w: 4,  san: 'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6 a3 c4' },                   // French, Advance
  { w: 2,  san: 'e4 e6 d4 d5 Nd2 Nf6 e5 Nfd7 Bd3 c5 c3 Nc6' },                // French, Tarrasch
  { w: 2,  san: 'e4 e6 d4 d5 Nc3 Bb4 e5 c5 a3 Bxc3+ bxc3 Ne7' },              // French, Winawer
  { w: 4,  san: 'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5 O-O Nc6' },                 // Caro-Kann, Advance
  { w: 4,  san: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6' },              // Caro-Kann, Classical
  { w: 3,  san: 'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5' },            // Scandinavian
  { w: 2,  san: 'e4 d6 d4 Nf6 Nc3 g6 Nf3 Bg7 Be2 O-O O-O c6' },               // Pirc
  { w: 1,  san: 'e4 g6 d4 Bg7 Nc3 d6 Be3 a6 Qd2 b5' },                        // Modern
  { w: 1,  san: 'e4 Nf6 e5 Nd5 d4 d6 Nf3 Bg4 Be2 e6 O-O Be7' },               // Alekhine
  // 1.d4
  { w: 7,  san: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6' },         // QGD, Tartakower
  { w: 3,  san: 'd4 d5 c4 e6 Nf3 Nf6 g3 Be7 Bg2 O-O O-O dxc4' },              // Catalan
  { w: 5,  san: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6' },                // Slav
  { w: 3,  san: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6 e3 Nbd7 Bd3 dxc4' },              // Semi-Slav, Meran
  { w: 3,  san: 'd4 d5 c4 dxc4 Nf3 Nf6 e3 e6 Bxc4 c5 O-O a6' },               // QGA
  { w: 6,  san: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5 O-O Nc6' },        // King's Indian
  { w: 5,  san: 'd4 Nf6 c4 e6 Nc3 Bb4 e3 O-O Bd3 d5 Nf3 c5' },                // Nimzo-Indian, Rubinstein
  { w: 2,  san: 'd4 Nf6 c4 e6 Nc3 Bb4 Qc2 O-O a3 Bxc3+ Qxc3 b6' },            // Nimzo-Indian, Classical
  { w: 3,  san: 'd4 Nf6 c4 e6 Nf3 b6 g3 Ba6 b3 Bb4+ Bd2 Be7' },               // Queen's Indian
  { w: 4,  san: 'd4 Nf6 c4 g6 Nc3 d5 cxd5 Nxd5 e4 Nxc3 bxc3 Bg7 Nf3 c5' },    // Grünfeld, Exchange
  { w: 2,  san: 'd4 Nf6 c4 c5 d5 e6 Nc3 exd5 cxd5 d6 e4 g6' },                // Modern Benoni
  { w: 5,  san: 'd4 d5 Nf3 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nbd2 Bd6' },               // London
  { w: 3,  san: 'd4 Nf6 Nf3 e6 Bf4 c5 e3 Nc6 c3 d5 Nbd2 Bd6' },               // London vs ...Nf6
  { w: 2,  san: 'd4 f5 g3 Nf6 Bg2 g6 Nf3 Bg7 O-O O-O c4 d6' },                // Dutch, Leningrad
  // Flank openings
  { w: 4,  san: 'c4 e5 Nc3 Nf6 Nf3 Nc6 g3 d5 cxd5 Nxd5 Bg2 Nb6' },            // English, Four Knights
  { w: 3,  san: 'c4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7 Nf3 e6 O-O Nge7' },              // English, Symmetrical
  { w: 2,  san: 'c4 Nf6 Nc3 e6 Nf3 d5 d4 Be7 Bg5 O-O' },                      // English into QGD
  { w: 3,  san: 'Nf3 d5 g3 Nf6 Bg2 e6 O-O Be7 d3 O-O Nbd2 c5' },              // Réti / King's Indian Attack
  { w: 2,  san: 'Nf3 Nf6 c4 g6 Nc3 Bg7 e4 d6 d4 O-O Be2 e5' },                // Réti into King's Indian
];

// Book behaviour by engine-scale rating. Design values (uncalibrated), editable here.
export const BOOK = {
  defaultMaxPlies: 12,      // user cap: plies from the start where the book may answer
  depthAt: [[400, 4], [1000, 6], [1600, 10], [2200, 14]], // weaker players leave theory earlier
  temperature: [[400, 1.8], [1600, 1.0], [2400, 0.6]],    // >1 flattens popularity, <1 favours main lines
};
