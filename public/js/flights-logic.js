'use strict';

// ---------- paper planes between desks: when does one fly (pure logic, no DOM) ----------
// A subagent that starts working gets a paper plane from AlifGunadi's desk; one that finishes sends one back. The page only sees desk
// statuses, so a flight is read from a change of status between two states. The drawing is in flights.js.

const FLIGHT_MS = 1100;  // how long one flight takes
const FLIGHT_MAX = 4;    // at most this many start from one state message (a replay or a reconnect changes many desks at once)

// prev and next: Map (desk id -> desk). Returns [{ from, to, kind: 'out' | 'back' }]. No flights without a previous state (the first message).
function flightsFor(prev, next, mainId) {
  const out = [];
  if (!prev || !prev.size || !next) return out;
  for (const [id, d] of next) {
    if (id === mainId || !prev.has(id)) continue;
    const was = prev.get(id).status, now = d.status;
    if (now === 'working' && was !== 'working') out.push({ from: mainId, to: id, kind: 'out' });
    else if (now === 'done' && was === 'working') out.push({ from: id, to: mainId, kind: 'back' });
    if (out.length >= FLIGHT_MAX) break;
  }
  return out;
}

// Where a flight is at progress u (0..1) between two points: the position and the height of the plane (it rises and falls in an arc),
// and the direction it points in on the floor.
function flightAt(ax, ay, bx, by, u) {
  const e = u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2; // ease in and out
  return { x: ax + (bx - ax) * e, y: ay + (by - ay) * e, z: 30 + 44 * Math.sin(Math.PI * u), dx: bx - ax, dy: by - ay };
}
