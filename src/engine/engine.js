import { parseInfo, parseBestmove, collectLines } from '../core/uci.js';

const SILENT_MS = 8000;       // no bestmove this long after the search time: the engine is stuck
const MAX_COMMAND = 4000;     // the app relays commands up to 4096 characters

function positionCommand(fen, history) {
  if (history && history.length) {
    const cmd = `position startpos moves ${history.join(' ')}`;
    if (cmd.length <= MAX_COMMAND) return cmd;
  }
  return `position fen ${fen}`;
}

/**
 * UCI driver over any line transport: transport.send(cmd); transport.onLine = (line) => ...
 * One search at a time; a new search stops the running one first.
 */
export class Engine {
  constructor(transport) {
    this.t = transport;
    this.waiters = [];
    this.options = new Map();
    this.current = null;      // { gen, lines: [], onInfo, resolve }
    this.gen = 0;
    this.chain = Promise.resolve();
    this.t.onLine = (line) => this._line(line);
  }

  _line(line) {
    for (let i = 0; i < this.waiters.length; i++) {
      if (this.waiters[i].test(line)) { const w = this.waiters.splice(i, 1)[0]; w.resolve(line); i--; }
    }
    const cur = this.current;
    if (!cur) return;
    const info = parseInfo(line);
    if (info) { cur.lines.push(info); if (cur.onInfo) cur.onInfo(info); return; }
    const bm = parseBestmove(line);
    if (bm) { this.current = null; cur.resolve({ lines: collectLines(cur.lines), bestmove: bm.move, ponder: bm.ponder, gen: cur.gen }); }
  }

  _wait(test, timeoutMs = 10000) {
    return new Promise((resolve, reject) => {
      const w = { test, resolve: (line) => { clearTimeout(timer); resolve(line); } };
      this.waiters.push(w);
      const timer = setTimeout(() => {
        const i = this.waiters.indexOf(w);
        if (i >= 0) { this.waiters.splice(i, 1); reject(new Error('engine timeout')); }
      }, timeoutMs);
    });
  }

  async init() {
    // The engine outlives page reloads in the app: end a search the previous page left running.
    // Its bestmove arrives before uciok and is ignored because no search is current.
    this.t.send('stop');
    this.t.send('uci');
    await this._wait((l) => l === 'uciok', 30000);
    this.t.send('setoption name Hash value 16');
    await this.ready();
  }

  async ready() {
    this.t.send('isready');
    await this._wait((l) => l === 'readyok', 30000);
  }

  _set(name, value) {
    const v = String(value);
    if (this.options.get(name) === v) return;
    this.options.set(name, v);
    this.t.send(`setoption name ${name} value ${v}`);
  }

  newGame() {
    this.chain = this.chain.then(async () => { this.t.send('ucinewgame'); await this.ready(); }).catch(() => {});
    return this.chain;
  }

  /** Cancel the running search (if any). Its promise resolves with stale=true. */
  async stop() {
    if (!this.current) return;
    const done = this._wait((l) => l.startsWith('bestmove'), 15000).catch(() => {});
    this.t.send('stop');
    await done;
  }

  /**
   * plan: {mode:'native'|'low'|'full', elo?, multiPv, movetime, depth?, searchMoves?}
   * history: UCI moves from the start position to `fen`, or null. With it the engine sees repetitions.
   * Resolves {lines, bestmove, stale}. stale=true when a newer search superseded this one.
   * Rejects when the engine stays silent well past the search time.
   */
  search(fen, plan, onInfo, history = null) {
    const gen = ++this.gen;
    if (this.current && !this.current.stopSent) { this.current.stopSent = true; this.t.send('stop'); }
    const run = async () => {
      if (gen !== this.gen) return { lines: [], bestmove: null, stale: true };
      await this.stop();
      if (plan.mode === 'native') {
        this._set('UCI_LimitStrength', 'true');
        this._set('UCI_Elo', plan.elo);
      } else {
        this._set('UCI_LimitStrength', 'false');
      }
      this._set('MultiPV', plan.multiPv);
      await this.ready();
      if (gen !== this.gen) return { lines: [], bestmove: null, stale: true };
      const res = new Promise((resolve) => { this.current = { gen, lines: [], onInfo, resolve }; });
      this.t.send(positionCommand(fen, history));
      const movetime = Math.max(50, plan.movetime | 0);
      let go = `go movetime ${movetime}`;
      if (plan.depth) go += ` depth ${plan.depth}`;
      if (plan.searchMoves) go += ` searchmoves ${plan.searchMoves.join(' ')}`; // takes the rest of the line
      this.t.send(go);
      let watchdog;
      const silent = new Promise((_, reject) => { watchdog = setTimeout(() => reject(new Error('engine silent')), movetime + SILENT_MS); });
      let r;
      try { r = await Promise.race([res, silent]); } catch (e) { this.current = null; throw e; } finally { clearTimeout(watchdog); }
      return { ...r, stale: gen !== this.gen };
    };
    const p = this.chain.then(run, run);
    this.chain = p.catch(() => {});
    return p;
  }

  /** Engine process was replaced: forget cached options, end the pending search as stale. */
  reset() {
    this.gen++;
    this.options.clear();
    this.waiters = [];
    const cur = this.current;
    this.current = null;
    if (cur) cur.resolve({ lines: [], bestmove: null, gen: cur.gen });
    this.chain = Promise.resolve();
  }

  /** Mark every queued/running search stale without starting a new one. */
  cancelAll() {
    this.gen++;
    if (this.current && !this.current.stopSent) { this.current.stopSent = true; this.t.send('stop'); }
  }
}
