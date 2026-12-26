// Node-side transport for the same Engine class the app uses: Stockfish WASM in a child process.
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { Engine } from '../src/engine/engine.js';

const require = createRequire(import.meta.url);

export function spawnEngine() {
  const path = require('stockfish').findEngine('lite-single');
  const child = spawn(process.execPath, [path], { stdio: 'pipe' });
  const transport = { onLine: null, send: (c) => child.stdin.write(c + '\n') };
  let buf = '';
  child.stdout.on('data', (d) => {
    buf += d;
    let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line && transport.onLine) transport.onLine(line);
    }
  });
  const engine = new Engine(transport);
  engine.kill = () => child.kill();
  return engine;
}
