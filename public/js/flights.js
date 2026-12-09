'use strict';

// ---------- paper planes between desks (drawing and the list of flights in the air) ----------
// Rules: flights-logic.js. Local to the page. Not with reduced motion (there is nothing to see move).

const flights = []; // { from, to, kind, t0 }

function noteFlights(prevMap, nextMap) {
  if (reduced) return;
  const now = performance.now();
  for (const f of flightsFor(prevMap, nextMap, MAIN_ID)) flights.push({ ...f, t0: now });
}

const deskSeatPoint = (id) => { const p = layout && layout.byId.get(id); return p ? [p.x + CX * p.k, p.y + 78 * p.k] : null; };

// Called after the scene is drawn, in the scene transform (like drawNavMarks).
function drawFlights(now) {
  if (!flights.length || !layout) { flights.length = 0; return; }
  ctx.save();
  ctx.lineJoin = 'round';
  for (let i = flights.length - 1; i >= 0; i--) {
    const f = flights[i], u = (now - f.t0) / FLIGHT_MS, a = deskSeatPoint(f.from), b = deskSeatPoint(f.to);
    if (u >= 1 || !a || !b) { flights.splice(i, 1); continue; }
    if (u < 0) continue;
    const q = flightAt(a[0], a[1], b[0], b[1], u), s = pj(q.x, q.y, q.z), g = pj(q.x, q.y, 0);
    // its shadow on the floor
    ctx.fillStyle = 'rgba(31,42,55,0.16)';
    ctx.beginPath(); ctx.ellipse(g[0], g[1], 6, 3, 0, 0, TAU); ctx.fill();
    // a short trail
    for (let k = 1; k <= 3; k++) {
      const t = flightAt(a[0], a[1], b[0], b[1], Math.max(0, u - k * 0.04)), ts = pj(t.x, t.y, t.z);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 - k * 0.12) + ')';
      ctx.beginPath(); ctx.arc(ts[0], ts[1], 2.6 - k * 0.5, 0, TAU); ctx.fill();
    }
    // the plane, pointing the way it flies on the screen
    const ahead = pj(q.x + Math.sign(q.dx) * 8, q.y + Math.sign(q.dy) * 8, q.z), ang = Math.atan2(ahead[1] - s[1], ahead[0] - s[0]);
    ctx.save();
    ctx.translate(s[0], s[1]);
    ctx.rotate(ang);
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-6, -5); ctx.lineTo(-3, 0); ctx.lineTo(-6, 5); ctx.closePath();
    ctx.fillStyle = f.kind === 'out' ? '#ffffff' : '#fff3c4';
    ctx.fill();
    ctx.strokeStyle = '#5b3b22'; ctx.lineWidth = 1 / sc;
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(8, 0); ctx.lineTo(-3, 0); ctx.strokeStyle = 'rgba(91,59,34,0.5)'; ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}
