// Opening names for the "what is this opening" label: standard theory, written from the start position.
// The longest line that matches the game wins. Every line is replayed with chess.js in tests.
export const OPENING_NAMES = `
e4 | King's Pawn Opening
e4 e5 | Open Game
e4 e5 Nf3 | King's Knight Opening
e4 e5 Nf3 Nc6 Bb5 | Ruy Lopez
e4 e5 Nf3 Nc6 Bb5 a6 | Ruy Lopez: Morphy Defense
e4 e5 Nf3 Nc6 Bb5 a6 Bxc6 | Ruy Lopez: Exchange Variation
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 | Ruy Lopez: Closed
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4 | Ruy Lopez: Open
e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 O-O c3 d5 | Ruy Lopez: Marshall Attack
e4 e5 Nf3 Nc6 Bb5 Nf6 | Ruy Lopez: Berlin Defense
e4 e5 Nf3 Nc6 Bb5 f5 | Ruy Lopez: Schliemann Gambit
e4 e5 Nf3 Nc6 Bb5 d6 | Ruy Lopez: Steinitz Defense
e4 e5 Nf3 Nc6 Bc4 | Italian Game
e4 e5 Nf3 Nc6 Bc4 Bc5 | Italian Game: Giuoco Piano
e4 e5 Nf3 Nc6 Bc4 Bc5 b4 | Evans Gambit
e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 | Italian Game: Giuoco Pianissimo
e4 e5 Nf3 Nc6 Bc4 Nf6 | Two Knights Defense
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 | Two Knights Defense: Knight Attack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 Bc5 | Traxler Counterattack
e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7 | Fried Liver Attack
e4 e5 Nf3 Nc6 Bc4 Be7 | Italian Game: Hungarian Defense
e4 e5 Nf3 Nc6 d4 | Scotch Game
e4 e5 Nf3 Nc6 d4 exd4 Bc4 | Scotch Gambit
e4 e5 Nf3 Nc6 d4 exd4 c3 | Göring Gambit
e4 e5 Nf3 Nc6 Nc3 | Three Knights Opening
e4 e5 Nf3 Nc6 Nc3 Nf6 | Four Knights Game
e4 e5 Nf3 Nc6 Nc3 Nf6 Nxe5 | Halloween Gambit
e4 e5 Nf3 Nc6 c3 | Ponziani Opening
e4 e5 Nf3 Nf6 | Petrov's Defense
e4 e5 Nf3 Nf6 Nxe5 Nc6 | Stafford Gambit
e4 e5 Nf3 Nf6 Nxe5 d6 Nxf7 | Petrov's Defense: Cochrane Gambit
e4 e5 Nf3 d6 | Philidor Defense
e4 e5 Nf3 f5 | Latvian Gambit
e4 e5 Nf3 d5 | Elephant Gambit
e4 e5 Nf3 f6 | Damiano Defense
e4 e5 f4 | King's Gambit
e4 e5 f4 exf4 | King's Gambit Accepted
e4 e5 f4 d5 | Falkbeer Countergambit
e4 e5 f4 Bc5 | King's Gambit Declined
e4 e5 Nc3 | Vienna Game
e4 e5 Nc3 Nf6 f4 | Vienna Gambit
e4 e5 Bc4 | Bishop's Opening
e4 e5 d4 | Center Game
e4 e5 d4 exd4 c3 | Danish Gambit
e4 e5 Qh5 | Wayward Queen Attack
e4 c5 | Sicilian Defense
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 | Sicilian: Najdorf
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6 | Sicilian: Dragon
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6 | Sicilian: Scheveningen
e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6 | Sicilian: Classical
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5 | Sicilian: Sveshnikov
e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6 | Sicilian: Accelerated Dragon
e4 c5 Nf3 Nc6 Bb5 | Sicilian: Rossolimo Attack
e4 c5 Nf3 d6 Bb5+ | Sicilian: Moscow Variation
e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6 | Sicilian: Taimanov
e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6 | Sicilian: Kan
e4 c5 c3 | Sicilian: Alapin
e4 c5 Nc3 | Sicilian: Closed
e4 c5 d4 cxd4 c3 | Sicilian: Smith-Morra Gambit
e4 c5 f4 | Sicilian: Grand Prix Attack
e4 c5 b4 | Sicilian: Wing Gambit
e4 c5 Bc4 | Sicilian: Bowdler Attack
e4 e6 | French Defense
e4 e6 d4 d5 e5 | French: Advance
e4 e6 d4 d5 exd5 | French: Exchange
e4 e6 d4 d5 Nd2 | French: Tarrasch
e4 e6 d4 d5 Nc3 Bb4 | French: Winawer
e4 e6 d4 d5 Nc3 Nf6 | French: Classical
e4 e6 d4 d5 Nc3 dxe4 | French: Rubinstein
e4 c6 | Caro-Kann Defense
e4 c6 d4 d5 e5 | Caro-Kann: Advance
e4 c6 d4 d5 exd5 cxd5 | Caro-Kann: Exchange
e4 c6 d4 d5 exd5 cxd5 c4 | Caro-Kann: Panov Attack
e4 c6 d4 d5 f3 | Caro-Kann: Fantasy Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 | Caro-Kann: Classical
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nd7 | Caro-Kann: Karpov Variation
e4 c6 d4 d5 Nc3 dxe4 Nxe4 Nf6 Ng5 h6 Nxf7 | Alien Gambit
e4 d5 | Scandinavian Defense
e4 d5 exd5 Qxd5 Nc3 Qa5 | Scandinavian: Main Line
e4 d5 exd5 Qxd5 Nc3 Qd6 | Scandinavian: Gubinsky-Melts
e4 d5 exd5 Nf6 | Scandinavian: Modern Variation
e4 d6 | Pirc Defense
e4 d6 d4 Nf6 Nc3 g6 f4 | Pirc: Austrian Attack
e4 g6 | Modern Defense
e4 Nf6 | Alekhine's Defense
e4 Nc6 | Nimzowitsch Defense
e4 b6 | Owen's Defense
e4 a6 | St. George Defense
e4 g5 | Borg Defense
d4 | Queen's Pawn Opening
d4 d5 | Queen's Pawn Game
d4 d5 c4 | Queen's Gambit
d4 d5 c4 e6 | Queen's Gambit Declined
d4 d5 c4 e6 Nc3 Nf6 cxd5 exd5 | Queen's Gambit Declined: Exchange
d4 d5 c4 e6 Nc3 c5 | Tarrasch Defense
d4 d5 c4 dxc4 | Queen's Gambit Accepted
d4 d5 c4 c6 | Slav Defense
d4 d5 c4 c6 Nf3 Nf6 Nc3 e6 | Semi-Slav Defense
d4 d5 c4 c6 cxd5 cxd5 | Slav: Exchange
d4 d5 c4 e5 | Albin Countergambit
d4 d5 c4 Nc6 | Chigorin Defense
d4 d5 Bf4 | London System
d4 Nf6 Bf4 | London System
d4 d5 Nf3 Nf6 Bf4 | London System
d4 Nf6 Nf3 e6 Bf4 | London System
d4 Nf6 Nf3 g6 Bf4 | London System
d4 d5 e4 | Blackmar-Diemer Gambit
d4 d5 e3 | Stonewall Setup
d4 d5 Nc3 Nf6 Bg5 | Richter-Veresov Attack
d4 d5 Nf3 Nf6 e3 | Colle System
d4 Nf6 Bg5 | Trompowsky Attack
d4 Nf6 Nf3 e6 Bg5 | Torre Attack
d4 Nf6 c4 g6 | King's Indian Defense
d4 Nf6 c4 g6 Nc3 Bg7 e4 | King's Indian Defense
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f3 | King's Indian: Sämisch
d4 Nf6 c4 g6 Nc3 Bg7 e4 d6 f4 | King's Indian: Four Pawns Attack
d4 Nf6 c4 g6 Nc3 d5 | Grünfeld Defense
d4 Nf6 c4 e6 | Indian Game
d4 Nf6 c4 e6 Nc3 Bb4 | Nimzo-Indian Defense
d4 Nf6 c4 e6 Nf3 b6 | Queen's Indian Defense
d4 Nf6 c4 e6 Nf3 Bb4+ | Bogo-Indian Defense
d4 Nf6 c4 e6 g3 | Catalan Opening
d4 Nf6 c4 e6 Nf3 d5 | Queen's Gambit Declined
d4 Nf6 c4 c5 | Benoni Defense
d4 Nf6 c4 c5 d5 e6 | Modern Benoni
d4 Nf6 c4 c5 d5 b5 | Benko Gambit
d4 Nf6 c4 e5 | Budapest Gambit
d4 Nf6 c4 e5 dxe5 Ne4 | Budapest: Fajarowicz
d4 Nf6 Nc3 d5 Bf4 | Jobava London
d4 d5 Nc3 Nf6 Bf4 | Jobava London
d4 e5 | Englund Gambit
d4 f5 | Dutch Defense
d4 f5 c4 Nf6 g3 g6 | Dutch: Leningrad
d4 f5 e4 | Dutch: Staunton Gambit
d4 e6 | Horwitz Defense
d4 c5 | Old Benoni Defense
d4 d6 | Queen's Pawn: Wade Defense
d4 b5 | Polish Defense
c4 | English Opening
c4 e5 | English: Reversed Sicilian
c4 c5 | English: Symmetrical
c4 Nf6 | English: Anglo-Indian
Nf3 | Réti Opening
Nf3 d5 c4 | Réti Opening
Nf3 d5 g3 | King's Indian Attack
b3 | Nimzo-Larsen Attack
f4 | Bird Opening
f4 e5 | Bird: From's Gambit
b4 | Polish Opening
g3 | Benko Opening
g4 | Grob Opening
Nc3 | Van Geet Opening
e3 | Van 't Kruijs Opening
d3 | Mieses Opening
a3 | Anderssen's Opening
c3 | Saragossa Opening
f3 | Barnes Opening
h4 | Desprez Opening
a4 | Ware Opening
h3 | Clemenz Opening
Nh3 | Amar Opening
Na3 | Durkin Opening
`.trim().split('\n').map((l) => { const [san, name] = l.split(' | '); return { san: san.split(' '), name }; });
