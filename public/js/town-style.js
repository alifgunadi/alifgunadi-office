'use strict';

// ---------- the look of the office: a small town seen from above, in the manner of a handheld role-playing game ----------
// Warm stone, brick and wood floors, plaster walls under terracotta roofs with blue-shuttered windows, round leafy bushes and trees,
// wooden signs, a dark brown ink line round things. Only drawing: the geometry, the walls and the collision stay in layout.js.
// The helpers draw with pj() and the helpers of draw2d.js / projection.js, so they work in every layout; the straight view (P.s = 0) is
// the one they are made for. Loaded before layout.js.

const TOWN = {
  ink: 'rgba(58,36,24,0.55)', inkSolid: '#3a2418',
  plaster: '#f3e6c9', plasterTop: '#fbf2dc', trim: '#c9ab78', ledge: '#e9dcbc', ledgeTop: '#f8efd8',
  roof: '#cf6a2f', roofHi: '#e98b45', roofLo: '#9c4119',
  frame: '#8a5a38', glass: '#a9d6f0', glassHi: 'rgba(255,255,255,0.65)', shutter: '#2f5f9e', shutterHi: '#4a7fc0', shutterLo: '#234a7c',
  stone: '#b9a581', stoneFlank: '#8d7a58',
  leaf: ['#2d7a3c', '#3f9a4c', '#59b85a', '#86d36f'], leafInk: '#1b4527', trunk: '#7a4a2a', trunkLo: '#5a3320',
  signFill: '#fff3d4', signEdge: '#8a5a38', signText: '#4a2d1c',
};

// A small deterministic number from two integers, so a brick keeps its tone from frame to frame and from one reload to the next.
function townHash(a, b) {
  let h = (a * 374761393 + b * 668265263) | 0;
  h = (h ^ (h >>> 13)) * 1274126177 | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

// The pattern of a floor: rows of bricks / planks / flagstones (rowH x bw, every other row shifted by half), some a little lighter or
// darker, with joints. `z` is a zone: x, y, w, h, floor (the colour), joint (the colour of the joints), tile: [rowH, bw].
function townFloor(z) {
  const [rowH, bw] = z.tile || [28, 56];
  const x0 = z.x, y0 = z.y, x1 = z.x + z.w, y1 = z.y + z.h;
  const rows = Math.ceil((y1 - y0) / rowH);
  ctx.save();
  ctx.beginPath();
  for (const [i, c] of [pj(x0, y0, 0), pj(x1, y0, 0), pj(x1, y1, 0), pj(x0, y1, 0)].entries()) (i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]));
  ctx.closePath();
  ctx.clip();
  const zi = Math.round(z.x * 7 + z.y * 13);
  for (let r = 0; r < rows; r++) {
    const ya = y0 + r * rowH, yb = Math.min(y1, ya + rowH), shift = (r % 2) * bw / 2 - bw;
    for (let i = 0, x = x0 + shift; x < x1; x += bw, i++) {
      const t = townHash(zi + i, r);
      if (t < 0.22) flat(Math.max(x0, x), ya, Math.min(x1, x + bw), yb, 0.1, 'rgba(255,255,255,0.22)');
      else if (t > 0.82) flat(Math.max(x0, x), ya, Math.min(x1, x + bw), yb, 0.1, 'rgba(90,60,30,0.10)');
    }
  }
  ctx.beginPath();
  for (let r = 0; r <= rows; r++) {
    const ya = y0 + r * rowH, a = pj(x0, ya, 0), b = pj(x1, ya, 0);
    ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
    if (r === rows) break;
    const yb = Math.min(y1, ya + rowH), shift = (r % 2) * bw / 2 - bw;
    for (let x = x0 + shift; x < x1; x += bw) {
      if (x <= x0) continue;
      const c = pj(x, ya, 0), d = pj(x, yb, 0);
      ctx.moveTo(c[0], c[1]); ctx.lineTo(d[0], d[1]);
    }
  }
  ctx.lineWidth = 1; ctx.lineCap = 'butt'; ctx.strokeStyle = z.joint || 'rgba(110,86,58,0.35)';
  ctx.stroke();
  ctx.restore();
}

// The sloping roof above the front of a tall back wall (the wall between x0 and x1, from y0 to y1, `h` high): terracotta tiles in rows, a dark
// line under the eaves.
function townRoof(x0, y0, x1, y1, h) {
  const rise = 20, e = y1 + 3, r = y0 - 1;
  const E = (x) => pj(x, e, h - 1), R = (x) => pj(x, r, h + rise);
  const quad = [E(x0), E(x1), R(x1), R(x0)];
  fillPoly(quad, TOWN.roof);
  const rowsN = 4;
  ctx.save();
  ctx.beginPath(); quad.forEach((c, i) => (i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1]))); ctx.closePath(); ctx.clip();
  const at = (x, t) => { const a = E(x), b = R(x); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]; };
  ctx.fillStyle = TOWN.roofHi;
  for (let i = 0; i < rowsN; i += 2) { const a = at(x0, i / rowsN), b = at(x1, i / rowsN), c = at(x1, (i + 1) / rowsN), d = at(x0, (i + 1) / rowsN); ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.lineTo(d[0], d[1]); ctx.closePath(); ctx.fill(); }
  ctx.beginPath();
  for (let i = 0; i <= rowsN; i++) { const a = at(x0, i / rowsN), b = at(x1, i / rowsN); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  for (let i = 0; i < rowsN; i++) {
    for (let x = x0 + (i % 2) * 9; x < x1; x += 18) { const a = at(x, i / rowsN), b = at(x, (i + 1) / rowsN); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  }
  ctx.lineWidth = 1; ctx.strokeStyle = TOWN.roofLo; ctx.stroke();
  ctx.restore();
  ctx.beginPath(); ctx.moveTo(E(x0)[0], E(x0)[1]); ctx.lineTo(E(x1)[0], E(x1)[1]);
  ctx.lineWidth = 1.6; ctx.lineCap = 'round'; ctx.strokeStyle = TOWN.inkSolid; ctx.stroke();
}

// Windows with a wooden frame and two blue shutters on the front of a tall back wall (the plane y = `plane`).
function townWindows(x0, x1, plane, h) {
  const len = x1 - x0;
  if (len < 70) return;
  const n = Math.max(1, Math.floor(len / 120)), z0 = h * 0.28, z1 = h * 0.8, q = (u, z) => pj(u, plane, z);
  for (let i = 0; i < n; i++) {
    const c = x0 + (i + 0.5) * len / n;
    for (const s of [-1, 1]) { // shutters
      const a = c + s * 21, b = c + s * 33;
      fillPoly([q(a, z0), q(b, z0), q(b, z1), q(a, z1)], TOWN.shutter);
      ctx.strokeStyle = TOWN.shutterLo; ctx.lineWidth = 1; ctx.stroke();
      ctx.beginPath();
      for (let k = 1; k <= 3; k++) { const zz = z0 + (z1 - z0) * k / 4, p = q(a, zz), r = q(b, zz); ctx.moveTo(p[0], p[1]); ctx.lineTo(r[0], r[1]); }
      ctx.strokeStyle = TOWN.shutterHi; ctx.stroke();
    }
    fillPoly([q(c - 21, z0), q(c + 21, z0), q(c + 21, z1), q(c - 21, z1)], TOWN.frame); // frame
    fillPoly([q(c - 17, z0 + 3), q(c + 17, z0 + 3), q(c + 17, z1 - 3), q(c - 17, z1 - 3)], TOWN.glass);
    fillPoly([q(c - 17, z0 + 3), q(c - 6, z0 + 3), q(c + 5, z1 - 3), q(c - 6, z1 - 3)], TOWN.glassHi);
    ctx.beginPath(); const m0 = q(c, z0 + 3), m1 = q(c, z1 - 3); ctx.moveTo(m0[0], m0[1]); ctx.lineTo(m1[0], m1[1]);
    ctx.lineWidth = 1.2; ctx.strokeStyle = TOWN.frame; ctx.stroke();
  }
}

// A round leafy blob with the dark outline all the plants share: a base colour, a lighter cap towards the light (top left).
function townBlob(x, y, r, col, hi) {
  ctx.beginPath(); ctx.arc(x, y, r, 0, TAU);
  ctx.fillStyle = col; ctx.fill();
  ctx.lineWidth = 1.5; ctx.strokeStyle = TOWN.leafInk; ctx.stroke();
  if (hi) {
    ctx.beginPath(); ctx.arc(x - r * 0.28, y - r * 0.3, r * 0.6, 0, TAU);
    ctx.fillStyle = hi; ctx.fill();
  }
}

function townShadow(x, y, rx, ry) {
  const c = pj(x, y, 0);
  ctx.beginPath(); ctx.ellipse(c[0] + rx * 0.15, c[1], rx, ry, 0, 0, TAU);
  ctx.fillStyle = 'rgba(58,36,24,0.20)'; ctx.fill();
}

// A round bush on the floor (r = 12 is the size of the old plants).
function drawBush(x, y, r) {
  const k = r / 12, c = pj(x, y, 0), L = TOWN.leaf;
  townShadow(x, y, 17 * k, 7 * k);
  for (const [dx, dy, rad, col, hi] of [[-9, -9, 9, L[0], L[1]], [9, -9, 9, L[0], L[1]], [0, -15, 10, L[1], L[2]], [0, -6, 11, L[1], L[2]]]) townBlob(c[0] + dx * k, c[1] + dy * k, rad * k, col, hi);
}

// A tree: a trunk and a big round crown of overlapping blobs (s = 1 is about 56 units tall).
function drawTree(x, y, s) {
  const c = pj(x, y, 0), L = TOWN.leaf;
  townShadow(x, y, 26 * s, 10 * s);
  box(x - 4 * s, y - 3 * s, x + 4 * s, y + 3 * s, 0, 22 * s, TOWN.trunk, { noShadow: true });
  const top = pj(x, y, 30 * s);
  for (const [dx, dy, rad, col, hi] of [[-17, 8, 14, L[0], L[1]], [17, 8, 14, L[0], L[1]], [0, 2, 17, L[0], L[1]], [-13, -9, 15, L[1], L[2]], [13, -9, 15, L[1], L[2]], [0, -20, 16, L[1], L[2]], [-3, -6, 13, L[2], L[3]]]) {
    townBlob(top[0] + dx * s, top[1] + dy * s, rad * s, col, hi);
  }
}

// A wooden sign for a room's name: a cream board with a brown edge.
function townSign(w, h) {
  rr(0, 0, w, h, 6);
  ctx.fillStyle = TOWN.signFill; ctx.fill();
  ctx.lineWidth = 2; ctx.strokeStyle = TOWN.signEdge; ctx.stroke();
}
