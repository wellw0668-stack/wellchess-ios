// Bundles the page script and copies the engine files into the iOS app's Web folder.
// Output (all served/loaded by the app):
//   ios/WellChess/Web/wellchess.js                  injected into chess.com (WKContentWorld "wellchess")
//   ios/WellChess/Web/surface.html, surface.js      panel and arrows when they are drawn outside the captured window
//   ios/WellChess/Web/engine/engine.html, engine.js engine host page, served as wellchess://app/engine/...
//   ios/WellChess/Web/engine/stockfish-19-lite-single.{js,wasm}
import { build } from 'esbuild';
import { copyFileSync, mkdirSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const web = join(root, 'ios', 'WellChess', 'Web');
const engineDir = join(web, 'engine');
mkdirSync(engineDir, { recursive: true });

await build({
  entryPoints: [join(root, 'src', 'main.js')],
  bundle: true,
  format: 'iife',
  target: ['safari15'],
  minify: true,
  legalComments: 'eof',
  loader: { '.png': 'dataurl' },
  outfile: join(web, 'wellchess.js'),
});

await build({
  entryPoints: [join(root, 'src', 'surface.js')],
  bundle: true,
  format: 'iife',
  target: ['safari15'],
  minify: true,
  legalComments: 'eof',
  loader: { '.png': 'dataurl' },
  outfile: join(web, 'surface.js'),
});
copyFileSync(join(root, 'src', 'surface-host', 'surface.html'), join(web, 'surface.html'));

const require = createRequire(import.meta.url);
const sfBin = dirname(require.resolve('stockfish/bin/stockfish-19-lite-single.js'));
for (const f of ['stockfish-19-lite-single.js', 'stockfish-19-lite-single.wasm']) copyFileSync(join(sfBin, f), join(engineDir, f));
copyFileSync(join(dirname(require.resolve('stockfish/package.json')), 'Copying.txt'), join(engineDir, 'STOCKFISH-COPYING.txt'));
copyFileSync(join(root, 'src', 'engine-host', 'engine.html'), join(engineDir, 'engine.html'));
copyFileSync(join(root, 'src', 'engine-host', 'engine.js'), join(engineDir, 'engine.js'));

for (const f of ['wellchess.js', 'surface.js', 'surface.html', 'engine/engine.html', 'engine/engine.js', 'engine/stockfish-19-lite-single.js', 'engine/stockfish-19-lite-single.wasm']) {
  console.log(f.padEnd(40), statSync(join(web, f)).size, 'bytes');
}
