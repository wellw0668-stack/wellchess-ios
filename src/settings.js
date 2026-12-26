import { DEFAULT_PRESSURE, DEFAULT_SCALE_OFFSET, UI_ELO_MIN, UI_ELO_MAX } from './config/strength.js';
import { clamp } from './core/strength.js';
import { BOOK } from './config/book.js';
import { repertoireFor } from './core/repertoire.js';

const KEY = 'wellchess:v1';

export const DEFAULTS = {
  enabled: true,
  elo: { bullet: 1200, blitz: 1200, rapid: 1200 },
  pool: 'auto',                 // 'auto' | 'bullet' | 'blitz' | 'rapid'
  scaleOffset: { ...DEFAULT_SCALE_OFFSET },
  showArrows: true,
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
  tab: 'play',                  // 'play' | 'review' | 'openings' | 'view' | 'more'
  advancedOpen: false,
  fab: null,                    // {x, y} in viewport px
};

function sanitize(s) {
  const out = structuredClone(DEFAULTS);
  if (!s || typeof s !== 'object') return out;
  for (const k of ['enabled', 'showArrows', 'showEvalBar', 'predict', 'marks', 'threats', 'voice', 'haptic', 'book', 'panelOpen', 'advancedOpen']) if (typeof s[k] === 'boolean') out[k] = s[k];
  if (Number.isFinite(s.bookMaxPlies)) out.bookMaxPlies = clamp(Math.round(s.bookMaxPlies), 2, 30);
  if (['play', 'review', 'openings', 'view', 'more'].includes(s.tab)) out.tab = s.tab;
  if (['auto', 'bullet', 'blitz', 'rapid'].includes(s.pool)) out.pool = s.pool;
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
