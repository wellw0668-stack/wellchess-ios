/**
 * Seconds per move for both players from the clocks.
 * samples: first reading after each ply, {ply, top, bottom, mine: whether the bottom player is to move}, in order; inc: increment or null.
 * Only neighbouring plies count, so moves made while the page was hidden are left out.
 * Returns {own, opp: average seconds or null, last: seconds of the user's last move or null}.
 */
export function paceOf(samples, inc) {
  const own = [], opp = [];
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i - 1], b = samples[i];
    if (b.ply !== a.ply + 1) continue;
    const before = a.mine ? a.bottom : a.top, after = a.mine ? b.bottom : b.top;
    if (!Number.isFinite(before) || !Number.isFinite(after)) continue;
    const spent = before - after + (inc || 0);
    if (spent >= 0) (a.mine ? own : opp).push(spent);
  }
  const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
  return { own: mean(own), opp: mean(opp), last: own.length ? own[own.length - 1] : null };
}
