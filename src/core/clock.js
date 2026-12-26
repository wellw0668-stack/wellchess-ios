/** Parse chess.com clock text: "9:31", "1:02:15", "0:09.8", "12.3". Returns seconds or null. */
export function parseClock(text) {
  const t = String(text).trim();
  let m = /^(\d{1,2}):(\d{2}):(\d{2})$/.exec(t);
  if (m) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  m = /^(\d{1,3}):(\d{2})(?:\.(\d))?$/.exec(t);
  if (m && +m[2] < 60) return +m[1] * 60 + +m[2] + (m[3] ? +m[3] / 10 : 0);
  m = /^(\d{1,2})\.(\d)$/.exec(t);
  if (m) return +m[1] + +m[2] / 10;
  return null;
}

/**
 * Increment detector: when the player's clock rises right after their own move,
 * the rise is the increment. Rounded to whole seconds, bounded to 0..60.
 */
export function detectIncrement(beforeSec, afterSec) {
  if (beforeSec == null || afterSec == null) return null;
  const d = afterSec - beforeSec;
  if (d < 0.5 || d > 60.5) return null;
  return Math.round(d);
}
