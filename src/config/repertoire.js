/**
 * Openings and gambits the user can choose per side. Each line is SAN from the start position and
 * contains both sides' moves; the hint follows it while the game stays on it.
 * Lines are standard opening theory; the Alien Gambit line (B15) was checked on 2026-12-26 against
 * Wikipedia's "List of chess gambits" and chess.com articles: 1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Ng5 h6 6.Nxf7.
 * Legality of every line is checked by tests (buildBook throws on an illegal move).
 */
export const REPERTOIRE = [
  // White
  { id: 'italian', side: 'w', name: 'Italian Game', lines: [
    'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4 exd4 cxd4 Bb4+ Bd2',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 d3 Be7 O-O O-O',
  ] },
  { id: 'ruy', side: 'w', name: 'Ruy Lopez', lines: [
    'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3',
    'e4 e5 Nf3 Nc6 Bb5 Nf6 O-O Nxe4 d4 Nd6 Bxc6 dxc6 dxe5 Nf5',
  ] },
  { id: 'london', side: 'w', name: 'London System', lines: [
    'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2',
    'd4 Nf6 Bf4 g6 e3 Bg7 Nf3 O-O Be2 d6 h3',
    'd4 Nf6 Bf4 e6 e3 c5 c3 Nc6 Nd2',
  ] },
  { id: 'queens-gambit', side: 'w', name: 'Queen\'s Gambit', lines: [
    'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3',
    'd4 d5 c4 dxc4 e3 Nf6 Bxc4 e6 Nf3 c5 O-O',
    'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4',
  ] },
  { id: 'kings-gambit', side: 'w', name: 'King\'s Gambit', lines: [
    'e4 e5 f4 exf4 Nf3 g5 h4 g4 Ne5',
    'e4 e5 f4 exf4 Nf3 d5 exd5 Nf6 Bb5+',
    'e4 e5 f4 Bc5 Nf3 d6 c3',
  ] },
  { id: 'evans', side: 'w', name: 'Evans Gambit', lines: [
    'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bxb4 c3 Ba5 d4 exd4 O-O',
    'e4 e5 Nf3 Nc6 Bc4 Bc5 b4 Bb6 a4 a6 Nc3',
  ] },
  { id: 'scotch-gambit', side: 'w', name: 'Scotch Gambit', lines: [
    'e4 e5 Nf3 Nc6 d4 exd4 Bc4 Bc5 c3 Nf6 cxd4 Bb4+ Bd2 Bxd2+ Nbxd2 d5',
    'e4 e5 Nf3 Nc6 d4 exd4 Bc4 Nf6 e5 d5 Bb5 Ne4 Nxd4',
  ] },
  { id: 'danish', side: 'w', name: 'Danish Gambit', lines: [
    'e4 e5 d4 exd4 c3 dxc3 Bc4 cxb2 Bxb2 d5 Bxd5 Nf6 Bxf7+ Kxf7 Qxd8',
    'e4 e5 d4 exd4 c3 d5 exd5 Qxd5 cxd4',
  ] },
  { id: 'smith-morra', side: 'w', name: 'Smith-Morra Gambit', lines: [
    'e4 c5 d4 cxd4 c3 dxc3 Nxc3 Nc6 Nf3 d6 Bc4 e6 O-O Nf6 Qe2',
    'e4 c5 d4 cxd4 c3 Nf6 e5 Nd5 cxd4',
  ] },
  { id: 'alien', side: 'w', name: 'Alien Gambit', lines: [
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 Kxf7',
  ] },
  { id: 'fried-liver', side: 'w', name: 'Fried Liver Attack', lines: [
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 Kxf7 Qf3+ Ke6 Nc3',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5 Bb5+ c6 dxc6 bxc6',
  ] },
  { id: 'vienna-gambit', side: 'w', name: 'Vienna Gambit', lines: [
    'e4 e5 Nc3 Nf6 f4 d5 fxe5 Nxe4 Nf3',
    'e4 e5 Nc3 Nf6 f4 exf4 e5 Ng8 Nf3',
  ] },
  { id: 'blackmar-diemer', side: 'w', name: 'Blackmar-Diemer Gambit', lines: [
    'd4 d5 e4 dxe4 Nc3 Nf6 f3 exf3 Nxf3',
  ] },

  // Black
  { id: 'najdorf', side: 'b', name: 'Sicilian Najdorf', lines: [
    'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6',
    'e4 c5 Nf3 d6 Bb5+ Bd7 Bxd7+ Qxd7',
    'e4 c5 c3 Nf6 e5 Nd5 d4 cxd4 Nf3',
    'e4 c5 Nc3 Nc6 g3 g6 Bg2 Bg7',
  ] },
  { id: 'caro-kann', side: 'b', name: 'Caro-Kann Defense', lines: [
    'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 h4 h6 Nf3 Nd7',
    'e4 c6 d4 d5 e5 Bf5 Nf3 e6 Be2 c5',
    'e4 c6 d4 d5 exd5 cxd5 Bd3 Nc6 c3 Nf6',
  ] },
  { id: 'french', side: 'b', name: 'French Defense', lines: [
    'e4 e6 d4 d5 Nc3 Nf6 Bg5 Be7 e5 Nfd7',
    'e4 e6 d4 d5 e5 c5 c3 Nc6 Nf3 Qb6',
    'e4 e6 d4 d5 Nd2 c5 exd5 Qxd5',
    'e4 e6 d4 d5 exd5 exd5',
  ] },
  { id: 'scandinavian', side: 'b', name: 'Scandinavian Defense', lines: [
    'e4 d5 exd5 Qxd5 Nc3 Qa5 d4 Nf6 Nf3 c6 Bc4 Bf5',
  ] },
  { id: 'stafford', side: 'b', name: 'Stafford Gambit', lines: [
    'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 d3 Bc5 Be2 h5',
    'e4 e5 Nf3 Nf6 Nxe5 Nc6 Nxc6 dxc6 e5 Ne4 d3 Bc5',
  ] },
  { id: 'traxler', side: 'b', name: 'Traxler Counterattack', lines: [
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Nxf7 Bxf2+ Kxf2 Nxe4+',
    'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 Bxf7+ Ke7 Bb3 Rf8',
  ] },
  { id: 'falkbeer', side: 'b', name: 'Falkbeer Countergambit', lines: [
    'e4 e5 f4 d5 exd5 e4 d3 Nf6 dxe4 Nxe4',
  ] },
  { id: 'englund', side: 'b', name: 'Englund Gambit', lines: [
    'd4 e5 dxe5 Nc6 Nf3 Qe7 Bf4 Qb4+ Bd2 Qxb2 Bc3 Bb4 Qd2 Bxc3 Qxc3 Qc1#',
  ] },
  { id: 'albin', side: 'b', name: 'Albin Countergambit', lines: [
    'd4 d5 c4 e5 dxe5 d4 Nf3 Nc6 g3 Bg4',
    'd4 d5 c4 e5 dxe5 d4 e3 Bb4+ Bd2 dxe3 Bxb4 exf2+ Ke2 fxg1=N+',
  ] },
  { id: 'budapest', side: 'b', name: 'Budapest Gambit', lines: [
    'd4 Nf6 c4 e5 dxe5 Ng4 Bf4 Nc6 Nf3 Bb4+ Nbd2 Qe7',
    'd4 Nf6 c4 e5 dxe5 Ne4',
  ] },
  { id: 'slav', side: 'b', name: 'Slav Defense', lines: [
    'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6',
    'd4 d5 c4 c6 cxd5 cxd5 Nc3 Nf6',
  ] },
  { id: 'benko', side: 'b', name: 'Benko Gambit', lines: [
    'd4 Nf6 c4 c5 d5 b5 cxb5 a6 bxa6 Bxa6',
  ] },
  { id: 'kings-indian', side: 'b', name: 'King\'s Indian Defense', lines: [
    'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5',
    'd4 Nf6 Nf3 g6 g3 Bg7 Bg2 O-O',
    'd4 Nf6 Bf4 g6 e3 Bg7',
  ] },
];
