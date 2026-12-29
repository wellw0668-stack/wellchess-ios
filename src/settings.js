import { DEFAULT_PRESSURE, DEFAULT_SCALE_OFFSET, UI_ELO_MIN, UI_ELO_MAX } from './config/strength.js';
import { clamp } from './core/strength.js';
import { BOOK } from './config/book.js';
import { repertoireFor } from './core/repertoire.js';

const KEY = 'wellchess:v1';

export const DEFAULTS = {
  enabled: true,
  elo: { bullet: 1200, blitz: 1200, rapid: 1200 },
  scaleOffset: { ...DEFAULT_SCALE_OFFSET },
  hint: 'arrow',                // 'arrow' | 'piece' (only which piece to move) | 'tap' (nothing until asked)
  instant: true,                // short searches and answers prepared on the opponent's time
  why: true,                    // reasons for the move and other candidates
  details: false,               // hint card opened to everything known about the move
  arrowColor: 'white',          // ui/arrows.js: ARROW_COLORS
  arrowSize: 'normal',          // ui/arrows.js: ARROW_SIZES
  showArrows: true,
  altArrow: true,               // thin arrow for the second-best move
  showEvalBar: true,
  predict: true,                // opponent's expected move + our premove answer
  marks: true,                  // ?!, ?, ?? on the square of the last move
  threats: true,                // ring the square the opponent threatens
  voice: false,                 // say the hint aloud
  haptic: false,                // tap when the hint is ready
  book: true,                   // opening book for the first moves
  bookMaxPlies: BOOK.defaultMaxPlies,
  repertoire: { w: [], b: [] }, // chosen opening ids per side (config/repertoire.js); empty = none
  pressure: { ...DEFAULT_PRESSURE },
  panelOpen: false,
  tab: 'play',                  // 'play' | 'review' | 'openings' | 'setup'
  advancedOpen: false,
  fab: null,                    // {x, y} in viewport px
};

/** Stored or restored settings with every value checked; unknown ones get the default. */
export function sanitize(s) {
  const out = structuredClone(DEFAULTS);
  if (!s || typeof s !== 'object') return out;
  for (const k of ['enabled', 'showArrows', 'altArrow', 'showEvalBar', 'predict', 'marks', 'threats', 'voice', 'haptic', 'book', 'instant', 'why', 'details', 'panelOpen', 'advancedOpen']) if (typeof s[k] === 'boolean') out[k] = s[k];
  if (Number.isFinite(s.bookMaxPlies)) out.bookMaxPlies = clamp(Math.round(s.bookMaxPlies), 2, 30);
  if (['play', 'review', 'openings', 'setup'].includes(s.tab)) out.tab = s.tab;
  if (['white', 'mint', 'violet'].includes(s.arrowColor)) out.arrowColor = s.arrowColor;
  if (['slim', 'normal', 'bold'].includes(s.arrowSize)) out.arrowSize = s.arrowSize;
  if (['arrow', 'piece', 'tap'].includes(s.hint)) out.hint = s.hint;
  for (const side of ['w', 'b']) {
    const ids = s.repertoire?.[side];
    if (Array.isArray(ids)) out.repertoire[side] = [...new Set(ids)].filter((id) => repertoireFor(side).some((r) => r.id === id));
  }
  for (const p of ['bullet', 'blitz', 'rapid']) {
    if (Number.isFinite(s.elo?.[p])) out.elo[p] = clamp(Math.round(s.elo[p]), UI_ELO_MIN, UI_ELO_MAX);
    if (Number.isFinite(s.scaleOffset?.[p])) out.scaleOffset[p] = clamp(Math.round(s.scaleOffset[p]), -800, 800);
  }
  const pr = s.pressure || {};
  if (typeof pr.enabled === 'boolean') out.pressure.enabled = pr.enabled;
  if (Number.isFinite(pr.thresholdSec)) out.pressure.thresholdSec = clamp(pr.thresholdSec, 15, 600);
  if (Number.isFinite(pr.maxEloDrop)) out.pressure.maxEloDrop = clamp(pr.maxEloDrop, 0, 800);
  if (s.fab && Number.isFinite(s.fab.x) && Number.isFinite(s.fab.y)) out.fab = { x: s.fab.x, y: s.fab.y };
  return out;
}

export function loadSettings() {
  try { return sanitize(JSON.parse(localStorage.getItem(KEY))); } catch { return structuredClone(DEFAULTS); }
}

export function saveSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* storage disabled: settings live for this page only */ }
}
