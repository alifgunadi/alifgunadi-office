'use strict';

// ---------- replay of the recent activity: the maths (pure logic, no DOM) ----------
// The log the server sends (oldest first, at most 100 entries: { t, desk, status, text }) is played again on the floor, faster. The
// page part (timer, bar, menu item) is in replay.js.

const REPLAY_SPEEDS = [5, 10, 30];
const REPLAY_FIRST_MS = 500;   // before the first entry
const REPLAY_MIN_GAP_MS = 160; // however fast, two entries are never closer than this on screen, so each one can be seen
const REPLAY_MAX_GAP_MS = 1600; // and a quiet hour in the log is not a quiet hour on screen

// How long to wait on screen before entry i (i >= 1) is shown, when the log is played `speed` times faster.
function replayDelay(entries, i, speed) {
  if (i <= 0 || !entries[i] || !entries[i - 1]) return REPLAY_FIRST_MS;
  const gap = Number(entries[i].t) - Number(entries[i - 1].t);
  const ms = (gap > 0 ? gap : 0) / (speed > 0 ? speed : 1);
  return Math.min(REPLAY_MAX_GAP_MS, Math.max(REPLAY_MIN_GAP_MS, ms));
}

// The desks after entries 0..upto have been played: every desk of `base` starts idle, then each entry sets the status and activity of
// its desk. Returns a new map (id -> desk); `base` is not changed.
function replayDesks(base, entries, upto, now) {
  const out = Object.create(null);
  for (const [id, d] of Object.entries(base || {})) out[id] = { ...d, status: 'idle', activity: '', updatedAt: now };
  for (let i = 0; i <= upto && i < entries.length; i++) {
    const e = entries[i];
    if (!e || typeof e.desk !== 'string' || !out[e.desk]) continue; // a guest that has left is not drawn again
    out[e.desk] = { ...out[e.desk], status: e.status || 'idle', activity: String(e.text ?? ''), updatedAt: now };
  }
  return out;
}
