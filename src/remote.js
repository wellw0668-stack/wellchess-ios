// Stand-ins for Panel and Overlay used on the chess.com side while the real ones run in the surface
// window, the one the system leaves out of screen recordings. Same methods, same constructor, so
// main.js builds one or the other and knows nothing else about the split.

import { receiveAt, sendTo } from './link.js';

// Every Panel method main.js calls. Their arguments are plain data, which is what lets the panel sit
// in another document.
const PANEL_METHODS = ['setStatus', 'setResult', 'setGames', 'setGame', 'setView', 'setPace',
  'setOpening', 'setSide', 'setPool', 'setFloor', 'setCoach', 'setThreat'];

export class RemotePanel {
  /** Same signature as Panel: the callbacks fire when the surface reports what the user did. */
  constructor(settings, onChange, on) {
    this.s = settings;
    this.onChange = onChange;
    this.on = on;
    this.habit = null;      // read by main.js; the page keeps its own copy of what it sent
    this.diagOpen = false;  // reported back by the surface, it decides when to show more detail
    for (const m of PANEL_METHODS) this[m] = (...a) => this._call(m, a);
    this.sentInit = false;
    receiveAt('__wellchessPage', (msg) => this._fromSurface(msg));
  }

  /** Called on every redraw, like Panel.attach, so it has to be the settings' first send only. */
  attach() {
    if (this.sentInit) return;
    this.sentInit = true;
    this._init();
  }

  _init() { sendTo('wcSurface', { m: 'init', settings: this.s }); }

  /** The page's own Diag stays on the page for script errors; the surface builds its own from the app log. */
  setDiag() {}

  setHabit(habit) { this.habit = habit; this._call('setHabit', [habit]); }

  /** The line under "Now" in Diagnostics: state of the page, which only the page knows. */
  setLive(text) { this._call('setLive', [text]); }

  _call(f, a) { sendTo('wcSurface', { m: 'panel', f, a }); }

  _fromSurface(msg) {
    switch (msg.m) {
      case 'ready':
        // The surface loaded, or loaded again: it needs the settings whatever the page sent before.
        this.sentInit = true;
        this._init();
        break;
      case 'change':
        // The page's settings object is the one every closure in main.js reads: fill it in place.
        Object.assign(this.s, msg.settings);
        this.onChange(this.s, msg.reason, !!msg.live);
        break;
      case 'side': this.on.side(msg.side); break;
      case 'pool': this.on.pool(msg.pool); break;
      case 'reveal': this.on.reveal(); break;
      case 'restore': this.on.restore(msg.backup); break;
      case 'state': this.diagOpen = !!msg.diagOpen; break;
      default: break;
    }
  }
}

export class RemoteOverlay {
  constructor() {
    this.rectKey = '';
    this.drawKey = '';
  }

  attach() {}

  setRect(rect) {
    const key = `${rect.left | 0},${rect.top | 0},${rect.width | 0}`;
    if (key === this.rectKey) return;
    this.rectKey = key;
    sendTo('wcSurface', { m: 'rect', rect: { left: rect.left, top: rect.top, width: rect.width, height: rect.height } });
  }

  hide() {
    this.rectKey = '';
    sendTo('wcSurface', { m: 'hide' });
  }

  draw(payload) {
    const key = JSON.stringify(payload);
    if (key === this.drawKey) return;
    this.drawKey = key;
    sendTo('wcSurface', { m: 'draw', payload });
  }
}
