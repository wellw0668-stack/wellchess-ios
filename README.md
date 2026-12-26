# WellChess

iOS app: chess.com inside a WKWebView with Stockfish hints drawn over the board. Hints only: the app never moves pieces itself.

## Features

- **Hint arrow** (white): your move at the chosen strength. It appears at once; the prediction follows.
- **Opponent's move and premove** (on by default): the rose arrow is the expected reply, the dashed blue arrow is your answer to it. The premove is calculated at your chosen rating, and if the opponent plays the expected move the hint repeats it.
- **Premove check**: on the opponent's turn the premove is tested against their other strong moves. If it loses more than 1.5 pawns against one of them, the arrow turns amber and the panel names that move. The thresholds are design values (`PREMOVE` in `src/config/strength.js`).
- **Openings and gambits** for White and Black, including the Alien Gambit: hints follow the chosen line while the opponent stays in it (`src/config/repertoire.js`).
- **Side**: detected automatically; if it is wrong, set it by hand (Play → I play).
- **Live review** (Review tab): winning-chances graph, accuracy for both sides, list of mistakes. The last move gets a ?!, ? or ?? badge on the board. It uses the lichess formulas, so the numbers differ from chess.com Game Review.
- **Opponent's threats**: if passing your turn would cost more than 2 pawns, a rose ring marks the square the opponent is aiming at and the panel names the move. The threshold is a design value (`THREAT` in `src/config/strength.js`).
- **My games**: a journal of the last 30 games with your accuracy and the average.
- **Voice and vibration** (off by default, View tab): the app says your move and signals that the hint is ready.
- **Rating choice** from 400 to 3000 (chess.com points), separate for bullet, blitz and rapid. The pool is taken from the starting clock.
- **Time pressure**: below a threshold on your clock (2:00 by default) the engine gets weaker and thinks faster. The threshold and the maximum strength loss are adjustable.
- **Opening book** (on by default): 47 lines of mainstream theory, about 380 positions, transpositions included. Lower ratings leave the book earlier and vary more. The move limit is set in the panel. Popularity weights are design values, not game statistics (`src/config/book.js`).
- **Think time by complexity**: the number of moves, captures and checks stretches or shortens the search (×0.6 to ×1.4), plus a random spread of ±15%. A single legal move is answered immediately.
- Evaluation bar at the edge of the board, a move label next to the button, and a panel with depth, speed and engine mode.
- Floating button: tap to open the panel, drag to move it, hold to turn hints off or on.

## How strength works

| Engine-scale rating | Who picks the move |
|---|---|
| 3190 and above | Stockfish at full strength |
| 1320–3189 | Stockfish `UCI_LimitStrength` + `UCI_Elo` (calibrated by the Stockfish authors on the CCRL scale) |
| below 1320 | WellChess's own weak model: a depth-limited multi-line search, a choice weighted by centipawn loss, and random blunders. Calibrate with `npm run calibrate`; results are in `tools/calibration-result.json` |

Measured calibration of the weak model (2026-12-26, 100 games per match; levels 1.0–0.8 directly against `UCI_Elo` 1320, lower levels chained, so accuracy falls toward the bottom of the scale):

| level | 0.0 | 0.1 | 0.2 | 0.3 | 0.4 | 0.5 | 0.6 | 0.7 | 0.8 | 0.9 | 1.0 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| engine Elo | 298 | 326 | 415 | 588 | 591 | 672 | 768 | 789 | 1019 | 1173 | 1282 |

Engine rating = chess.com rating + **scale offset** (More → Fine tuning, separate for each pool).
The offset is 0 by default and **not calibrated**: nothing here has measured how human chess.com ratings relate to the CCRL scale.

To tune the offset with chess.com itself:
1. Choose a pool and a rating, for example blitz 1500.
2. Play 5 or more games with the hints. Note the Game Rating that chess.com Game Review gives each one.
3. Take the average. If it is 1700 with 1500 selected, set the blitz offset to −200: the engine plays stronger than its label. If it is 1300, set +200.
4. Repeat until the average matches the selected rating.

## Build

Requires Node 22+. The iOS build needs macOS with Xcode 16, or GitHub Actions (below).

```
npm ci
npm test          # pure logic + the real Stockfish WASM in Node
npm run build     # bundles src/ into ios/WellChess/Web/wellchess.js and copies the engine
```

### IPA without a Mac (GitHub Actions)

1. Push this folder to your own GitHub repository.
2. Actions → "Build unsigned IPA" → Run workflow.
3. Download the `WellChess-unsigned-ipa` artifact and unpack it: `WellChess-unsigned.ipa` is inside.
4. Sign and install it with Sideloadly or AltStore and your Apple ID (a free ID needs re-signing every 7 days).

### On a Mac

```
brew install xcodegen
npm ci && npm run build
cd ios && xcodegen generate && open WellChess.xcodeproj
```

## Layout

```
src/
  config/chesscom.js   chess.com DOM selectors: what was measured and where
  config/strength.js   all strength constants and their source
  core/                pure logic: position, clocks, UCI parsing, strength model, analysis, review
  dom/reader.js        reads the board, move list, orientation and clocks from the page
  engine/              UCI driver and the bridge to the native app
  engine-host/         page that runs Stockfish in a hidden WebView
  ui/                  overlay (arrows, evaluation bar) and panel
ios/
  project.yml          XcodeGen spec
  WellChess/           Swift code, assets, Web/ (created by npm run build)
tools/
  calibrate.mjs        calibration matches for the weak model
  harness.html         local copy of the chess.com board DOM for checks in a desktop browser
  dev-inject.js        runs the overlay in a desktop browser with the engine in an iframe
  make_icons.py        app icon from art/cover-source.webp
```

## Licenses

Stockfish is distributed under GPL-3.0 (`ios/WellChess/Web/engine/STOCKFISH-COPYING.txt`). An app that embeds it must be distributed under GPL-3.0 together with its source code. chess.js is BSD-2-Clause.
