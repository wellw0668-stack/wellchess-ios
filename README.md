# WellChess

chess.com with Stockfish hints drawn over the board: an iOS app (WKWebView) and a Windows program (WebView2) around the same script. Hints only: neither moves pieces itself.

## Features

- **Hint arrow** (white): your move at the chosen strength. It appears at once; the prediction follows.
- **Reasons** (on by default, Setup tab): the panel says why the move is good, for example "Forks king and rook" or "Protects the pawn on e5". Every reason is a fact checked on the board (`src/core/explain.js`); a quiet move without one shows none. The card shows the main reason; "More about this move" opens the rest, with the expected reply, the premove and two other candidates with their evaluations.
- **Alternative move** (on by default, Setup tab): a thin faint arrow shows a second good move on your turn. There is none when the next candidate is more than 1.5 pawns worse (`ALTERNATIVE` in `src/config/strength.js`), when it is a move you are being warned about, when it would run over the hint arrow, or while the hint follows an opening line or the book.
- **Strip under the board** (phones): the open panel is a narrow strip with the move, your chances, the evaluation, the expected reply and the premove. The board and the clocks stay visible. Drag it up for the whole panel, down to fold or close it.
- **Hint style** (Play tab): the full move at once, only the piece to move, or nothing until you tap the label. The last two are for learning: think first, then compare.
- **Opening name**: 162 standard lines (`src/config/openings.js`), the longest match is shown.
- **Opponent's move and premove** (on by default): the rose arrow is the expected reply, the dashed blue arrow is your answer to it. The premove is calculated at your chosen rating, and if the opponent plays the expected move the hint repeats it.
- **Premove check**: on the opponent's turn the premove is tested against their other strong moves. If it loses more than 1.5 pawns against one of them, the arrow turns amber and the panel names that move. The thresholds are design values (`PREMOVE` in `src/config/strength.js`).
- **Openings and gambits** for White and Black, including the Alien Gambit: hints follow the chosen line while the opponent stays in it (`src/config/repertoire.js`).
- **Side**: detected automatically; if it is wrong, set it by hand (Play → I play).
- **Live review** (Review tab): accuracy for both sides, the number of your mistakes and the costliest one, a winning-chances graph whose dots open the marked moves, and the most telling moments. The last move gets a !!, ?!, ? or ?? badge on the board. Moves are graded from Brilliant to Blunder; tap a key moment to open it on the panel's own board, with the reason and buttons or a swipe to step through the game. The list can show only your own moments. Step back through the move list on chess.com and the site's board shows the best move (white arrow) next to the one that was played (grey). It uses the lichess formulas, so the numbers differ from chess.com Game Review.
- **Opponent's threats**: if passing your turn would cost more than 2 pawns, a rose ring marks the square the opponent is aiming at and the panel names the move. The threshold is a design value (`THREAT` in `src/config/strength.js`).
- **PGN**: copy the game with move marks and evaluations (Review tab).
- **My games**: a journal of the last 60 games with your accuracy and the average. Tap a game to open its full review again.
- **Instant arrows** (Setup tab, on by default): the hint appears after a search of 0.1 s, and answers to the opponent's ten most likely moves are chosen while they think, so that most hints appear at once. Off: the search time follows your clock.
- **Opening preview** (Openings tab): tapping an opening shows its first moves and the position after them. Chosen openings come first when the tab opens.
- **My openings** (Review tab, from two games on the site): walk through your first twelve moves on a board, see how often you played each one and what chances it left you, and which moves keep costing you.
- **Habit warning** (hint card): if a move in this opening position cost you chances in two or more earlier games, the card names it before you play it again.
- **Game summary**: after mate or stalemate the Play tab shows your accuracy, your opponent's and a button to the review.
- **My progress** (Review tab, from two finished games): accuracy by game, by phase, by colour and by opening, and what your better moves had in common.
- **Time per move** (Play tab): your average and your opponent's, measured from the clocks.
- **Arrow style** (Setup tab): white, mint or violet, three widths, with an example board that changes at once.
- **Backup** (Setup tab): settings and journal as text to keep in Notes and paste back after a reinstall. Games are merged, settings are replaced.
- The panel fits small phones and a phone on its side: the review board stands next to the buttons.
- **Voice and vibration** (off by default, Setup tab): the app says your move and signals that the hint is ready.
- **Rating choice** from 400 to 3000 (chess.com points), saved separately for bullet, blitz and rapid and edited in one place. The format is taken from the starting clock; it can be set by hand for one game.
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

Engine rating = chess.com rating + **scale offset** (Setup → Fine tuning, separate for each pool).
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

### Windows program

Runs on Windows 11 (.NET Framework 4.8 and the WebView2 Runtime are part of it). The build uses the C# compiler of Windows, no SDK is needed.

1. Put three files of the [Microsoft.Web.WebView2](https://www.nuget.org/packages/Microsoft.Web.WebView2) package into `windows/lib`: `lib/net462/Microsoft.Web.WebView2.Core.dll`, `lib/net462/Microsoft.Web.WebView2.WinForms.dll` and `runtimes/win-x64/native/WebView2Loader.dll`.
2. `npm run build && npm run build:windows` creates `windows/out/WellChess-<version>-windows.zip`.

The program needs all files of the zip next to `WellChess.exe`. Profile, sign-in and window position are kept in `%LOCALAPPDATA%\WellChess`; `--data DIR` moves them. `--url http://127.0.0.1:8765/tools/harness.html` opens the local test page and a debugging port on 9333.

Keys: Alt+H hints on or off, Alt+W panel, Alt+S show a hidden hint, F11 full screen.

Differences from iOS: the script shares the page's JavaScript context (WebView2 has no isolated one for injected scripts), there is no vibration, and links that leave chess.com open in the default browser.

### Update the web part of an IPA without a build

`python tools/pack-ipa.py <base.ipa> <out.ipa>` puts the files from `ios/WellChess/Web` and the version from `package.json` into a copy of an existing unsigned IPA. This is enough while the Swift code is the same as in the base IPA.

## Layout

```
src/
  config/chesscom.js   chess.com DOM selectors: what was measured and where
  config/strength.js   all strength constants and their source
  core/                pure logic: position, clocks, UCI parsing, strength model, analysis, review
  dom/reader.js        reads the board, move list, orientation and clocks from the page
  native.js            channel to the app around the page: iOS, Windows or none
  engine/              UCI driver and the bridge to the native app
  engine-host/         page that runs Stockfish in a hidden WebView
  ui/                  overlay on the site's board, panel, the panel's own board and review page
ios/
  project.yml          XcodeGen spec
  WellChess/           Swift code, assets, Web/ (created by npm run build)
windows/
  src/                 C# program: window, engine host, links and ad hosts, event log
  lib/, out/           WebView2 libraries and the build result (not in git)
tools/
  build-windows.mjs    builds the Windows program
  calibrate.mjs        calibration matches for the weak model
  pack-ipa.py          puts a new web bundle into a copy of an unsigned IPA
  harness.html         local copy of the chess.com board DOM for checks in a desktop browser
  dev-inject.js        runs the overlay in a desktop browser with the engine in an iframe
  make_icons.py        app icons from art/cover-source.webp
```

## Licenses

Stockfish is distributed under GPL-3.0 (`ios/WellChess/Web/engine/STOCKFISH-COPYING.txt`). An app that embeds it must be distributed under GPL-3.0 together with its source code. chess.js is BSD-2-Clause. The WebView2 libraries in the Windows zip are Microsoft's, under the license of their NuGet package.
