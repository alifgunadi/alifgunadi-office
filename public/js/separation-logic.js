'use strict';

// ---------- keeping characters apart (pure maths, no DOM) ----------
// Needs nothing; `free(x, y)` is passed in (nav.js navFree on the layout grid). Everything is in world coordinates.
// The furniture is already kept clear by the walkers' routes (nav.js); this is for people meeting people: a body that moves
// steps aside for any body within SEP_R of it, bodies that stand still (a seat, a sofa slot, a dragon lying down) never move.
// It is a per-frame offset on top of the planned position, so nothing accumulates and a walker is back on its route as soon as it is past.

const SEP_R = 22;        // how close two bodies may come (centre to centre)
const SEP_BIAS = 7;      // sideways lean, so two bodies that meet head on (distance 0) pass on their own right instead of popping to a side

// bodies: [{ x, y, hx, hy, move }] (hx, hy: the way the body heads, move: it moved this frame). Returns [{ x, y }] per body (the same
// numbers as given for bodies that stay). A step is dropped (or halved) when the place it leads to is not free.
function separateBodies(bodies, free, R = SEP_R) {
  const out = bodies.map((b) => ({ x: b.x, y: b.y }));
  for (let i = 0; i < bodies.length; i++) {
    const a = bodies[i];
    if (!a.move) continue;
    const hl = Math.hypot(a.hx || 0, a.hy || 0) || 1, px = -(a.hy || 0) / hl, py = (a.hx || 1) / hl; // to its left
    let sx = 0, sy = 0;
    for (let j = 0; j < bodies.length; j++) {
      if (j === i) continue;
      const b = bodies[j];
      const dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
      if (!(d < R)) continue;
      const vx = dx + px * SEP_BIAS, vy = dy + py * SEP_BIAS, vl = Math.hypot(vx, vy) || 1;
      const push = (R - d) * (b.move ? 0.5 : 1); // two walkers share the way out
      sx += vx / vl * push; sy += vy / vl * push;
    }
    const sl = Math.hypot(sx, sy);
    if (sl < 0.01) continue;
    if (sl > R) { sx *= R / sl; sy *= R / sl; }
    // the step as planned, else turned a little to either side (a wall or a sofa may be in the way), whole or half; else stay on the route
    let placed = false;
    for (const k of [1, 0.5]) {
      for (const turn of [0, 0.7, -0.7, 1.4, -1.4]) {
        const cs = Math.cos(turn), sn = Math.sin(turn), nx = a.x + (sx * cs - sy * sn) * k, ny = a.y + (sx * sn + sy * cs) * k;
        if (!free || free(nx, ny) || !free(a.x, a.y)) { out[i] = { x: nx, y: ny }; placed = true; break; }
      }
      if (placed) break;
    }
  }
  return out;
}

