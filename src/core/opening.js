import { OPENING_NAMES } from '../config/openings.js';

/** Name of the longest known opening line the game (clean SAN moves) starts with, or null. */
export function openingName(sans) {
  let best = null;
  for (const o of OPENING_NAMES) {
    if (o.san.length <= sans.length && (!best || o.san.length > best.san.length) && o.san.every((m, i) => m === sans[i])) best = o;
  }
  return best && best.name;
}
