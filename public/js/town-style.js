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

// The floor of a room in the design: its flat colour (drawn by layout.js) with a thin line across every 28 design px.
function townFloor(z) {
  const step = 28 * STATION_PX * 1.04, x0 = z.x, x1 = z.x + z.w;
  ctx.beginPath();
  for (let y = z.y + step; y < z.y + z.h - 2; y += step) { const a = pj(x0, y, 0), b = pj(x1, y, 0); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); }
  ctx.lineWidth = 1; ctx.lineCap = 'butt'; ctx.strokeStyle = 'rgba(90,60,30,0.14)';
  ctx.stroke();
}

// The back wall of the floor plan as in the design, seen straight from the front: a terracotta roof strip, the plaster face with a row
// of windows (glass between two blue shutters, one every 72 design px) and a wooden trim along the floor. `fy` is the screen y of the
// floor line under it, x0..x1 its screen span. `low` (the walls Down): only a low plaster edge with the trim, no roof and no windows.
// TOWN_BACK_H / TOWN_BACK_LOW_H: how high it reaches above the floor line, in design px.
const TOWN_BACK_H = 48, TOWN_BACK_LOW_H = 8;
function townBackWall(x0, x1, fy, low) {
  const u = STATION_PX, top = fy - 36 * u;
  const R = (x, y, w, h, fill, lw, r) => stationShape(['r', x, y, w, h, fill, lw, r]);
  if (low) { R(x0, fy - TOWN_BACK_LOW_H * u, x1 - x0, TOWN_BACK_LOW_H * u, TOWN.plaster, 1); R(x0, fy - 4 * u, x1 - x0, 4 * u, TOWN.trim); return; }
  R(x0, top - 12 * u, x1 - x0, 12 * u, TOWN.roof, 1); R(x0, top - 12 * u, x1 - x0, 4 * u, TOWN.roofHi);
  R(x0, top, x1 - x0, 36 * u, TOWN.plaster, 1); R(x0, fy - 4 * u, x1 - x0, 4 * u, TOWN.trim);
  for (let x = x0 + 22 * u; x + 42 * u <= x1; x += 72 * u) {
    R(x, top + 6 * u, 8 * u, 22 * u, TOWN.shutter, 0, 1); R(x + 34 * u, top + 6 * u, 8 * u, 22 * u, TOWN.shutter, 0, 1);
    R(x + 8 * u, top + 6 * u, 26 * u, 22 * u, TOWN.glass, 1, 2); R(x + 8 * u, top + 6 * u, 26 * u, 6 * u, 'rgba(255,255,255,0.55)');
  }
}

// A wall of the plan standing up (the walls Up), seen straight from the front: its front face a shade darker under its top, both in
// `col` with the ink edge of the design. (x0, y0)..(x1, y1) is its footprint in world units, `h` its height.
function townWallUp(x0, y0, x1, y1, h, col) {
  const front = [pj(x0, y1, 0), pj(x1, y1, 0), pj(x1, y1, h), pj(x0, y1, h)], top = [pj(x0, y0, h), pj(x1, y0, h), pj(x1, y1, h), pj(x0, y1, h)];
  ctx.lineWidth = 1; ctx.lineJoin = 'round'; ctx.strokeStyle = TOWN.inkSolid;
  fillPoly(front, mix(col, -0.18)); ctx.stroke();
  fillPoly(top, col); ctx.stroke();
}

// A room's sign as in the design (RoomSign): a small cream board with a brown edge and the name in Nunito 10, in design px.
function townRoomSign(text) {
  ctx.font = '800 10px ' + FONT;
  const w = Math.round(ctx.measureText(text).width) + 17;
  stationShape(['r', 0, 0, w, 16, TOWN.signFill, 1, 4], TOWN.signEdge);
  ctx.fillStyle = TOWN.signText; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, 7, 8.5);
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

// ---------- the desk station of the design (Penpot "Station / …": 100 x 118 design px) ----------
// Drawn flat in its own frame (one design px is STATION_PX world units), in the coordinates of the design: the desk top starts at y 46,
// the owner sits at STATION_SEAT. layout.js places the frame (stationFrame) and splits it in two depth-sorted items: the chair back
// (behind the owner) and the desk with its monitor, things and plaque (in front).
const STATION_PX = 1.5, STATION_SEAT = [50, 47];
const STATION_LED = { working: '#fcd34d', waiting: '#fbbf24', done: '#4ade80', idle: '#8a7d6e' };
const STATION_GLOW = { working: 'rgba(252,211,77,0.28)', waiting: 'rgba(251,191,36,0.3)' };
// The things on each desk: [kind ('r' rectangle | 'e' ellipse), x, y, w, h, fill, ink width, radius].
const STATION_MUG = [['r', 76, 55, 8, 9, '#ffffff', 0.9, 2], ['r', 83, 57, 3, 5, null, 0.9, 2]];
const STATION_PROPS = {
  main: [['e', 76, 60, 14, 5, '#334155', 0.8], ['r', 82, 46, 2, 16, '#334155'], ['e', 74, 40, 18, 9, '#fbbf24', 0.9],
    ['r', 8, 54, 18, 10, '#f8fafc', 0.8, 1], ['r', 11, 57, 12, 1.2, '#b5a89a'], ['r', 11, 60, 9, 1.2, '#b5a89a']],
  'product-manager': [['r', 8, 54, 9, 9, '#fde047', 0.75], ['r', 17, 51, 9, 9, '#fda4af', 0.75], ['r', 13, 60, 9, 8, '#86efac', 0.75], ...STATION_MUG],
  'lead-business-analyst': [['r', 8, 50, 18, 16, '#f8fafc', 0.8, 1], ['r', 11, 59, 3, 5, '#3b82f6'], ['r', 16, 56, 3, 8, '#22c55e'], ['r', 21, 53, 3, 11, '#f59e0b'], ...STATION_MUG],
  'lead-solution-engineer': [['r', 8, 56, 9, 9, '#ffffff', 0.9, 2], ['r', 8, 56, 9, 3, '#6366f1'], ['e', 20, 58, 7, 7, '#fde68a', 0.8],
    ['r', 76, 54, 10, 12, '#f8fafc', 0.8, 1], ['r', 78, 57, 6, 1.2, '#6366f1']],
  'lead-ux': [['r', 8, 50, 16, 17, '#2a221b', 0.9, 2], ['e', 10, 53, 4.5, 4.5, '#f472b6'], ['e', 16, 53, 4.5, 4.5, '#fcd34d'], ['e', 10, 59, 4.5, 4.5, '#facc15'], ['e', 16, 59, 4.5, 4.5, '#4ade80'], ...STATION_MUG],
  'lead-system-analyst': [['r', 8, 50, 19, 16, '#f8fafc', 0.8, 1], ['r', 10, 53, 6, 4, null, 0.8], ['r', 19, 53, 6, 4, null, 0.8], ['r', 13, 60, 8, 4, null, 0.8], ['r', 15.5, 57, 1, 3, '#3a2418'], ...STATION_MUG],
  'lead-software-engineer': [['r', 6, 48, 22, 18, '#1f1913', 0.9, 2], ['r', 9, 52, 10, 1.6, '#4ade80'], ['r', 9, 56, 15, 1.6, '#fcd34d'], ['r', 9, 60, 8, 1.6, '#facc15'], ...STATION_MUG],
  'lead-ui': [['r', 8, 54, 5, 12, '#f472b6', 0.75], ['r', 13, 54, 5, 12, '#a78bfa', 0.75], ['r', 18, 54, 5, 12, '#38bdf8', 0.75], ['r', 23, 54, 5, 12, '#facc15', 0.75], ['r', 31, 56, 1.6, 12, '#ec4899', 0.75], ...STATION_MUG],
  'lead-dba': [['e', 8, 50, 17, 7, '#a855f7', 0.9], ['e', 8, 56, 17, 7, '#a855f7', 0.9], ['e', 8, 62, 17, 7, '#a855f7', 0.9], ['e', 10, 51, 6, 2, 'rgba(255,255,255,0.4)'], ...STATION_MUG],
  'lead-devops': [['r', 7, 48, 19, 19, '#334155', 0.9, 2], ['r', 10, 51, 13, 4, '#2a221b', 0, 1], ['e', 19, 52, 2, 2, '#4ade80'], ['r', 10, 57, 13, 4, '#2a221b', 0, 1], ['e', 19, 58, 2, 2, '#38bdf8'],
    ['r', 10, 63, 13, 4, '#2a221b', 0, 1], ['e', 19, 64, 2, 2, '#facc15'], ...STATION_MUG],
  'lead-qa': [['r', 8, 48, 16, 20, '#e2e8f0', 0.9, 2], ['r', 12, 46, 8, 4, '#8a7d6e', 0, 1], ['r', 11, 52, 3, 3, '#22c55e'], ['r', 16, 53, 6, 1.2, '#b5a89a'], ['r', 11, 57, 3, 3, '#22c55e'],
    ['r', 16, 58, 6, 1.2, '#b5a89a'], ['r', 11, 62, 3, 3, '#22c55e'], ['r', 16, 63, 6, 1.2, '#b5a89a'], ['e', 76, 58, 9, 6, '#ef4444', 0.8]],
  'lead-security': [['r', 9, 50, 15, 17, '#f59e0b', 0.9, 6], ['r', 14.5, 54, 4, 8, '#ffffff', 0, 1], ['r', 12, 57.5, 9, 2.2, '#ffffff', 0, 1], ...STATION_MUG],
  guest: [['r', 8, 54, 12, 9, '#f8fafc', 0.8, 1], ['r', 10, 56, 8, 1.2, '#b5a89a']],
};

function stationShape(s, ink) {
  const [kind, x, y, w, h, fill, lw, r] = s;
  if (kind === 'e') { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU); } else rr(x, y, w, h, r || 0);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (lw) { ctx.lineWidth = lw; ctx.strokeStyle = ink || TOWN.inkSolid; ctx.stroke(); }
}

// The chair back, behind the owner.
function drawStationChair() {
  stationShape(['r', 26, 16, 48, 44, '#475569', 1.3, 14]);
  stationShape(['r', 30, 20, 5, 34, 'rgba(255,255,255,0.14)', 0, 2]);
}

// The desk (top, front with two drawers, legs), the owner's things, the back of the monitor with its status light, the keyboard and the
// mouse, then the plaque under it. `st` is the desk status, `away` whether the owner is somewhere else, `dot` the colour of the plaque's dot.
function drawStationDesk(propsKey, st, away, text, dot) {
  const S = (...a) => stationShape(a);
  S('r', 2, 46, 96, 26, '#a87248', 1.4, 5); S('r', 6, 49, 88, 4, 'rgba(255,255,255,0.18)', 0, 2);
  S('r', 2, 68, 96, 16, '#8a5a38', 1.4, 4);
  S('r', 10, 72, 26, 8, 'rgba(0,0,0,0.18)', 0, 2); S('r', 64, 72, 26, 8, 'rgba(0,0,0,0.18)', 0, 2);
  S('r', 21, 75, 4, 2, '#fde68a'); S('r', 75, 75, 4, 2, '#fde68a');
  S('r', 7, 82, 7, 9, '#5a3a22', 1, 2); S('r', 86, 82, 7, 9, '#5a3a22', 1, 2);
  for (const p of STATION_PROPS[propsKey] || STATION_PROPS.guest) stationShape(p);
  if (!away && STATION_GLOW[st]) S('e', 30, 61, 40, 8, STATION_GLOW[st]);
  S('r', 34, 36, 32, 24, '#1f2937', 1.3, 3); S('r', 38, 40, 24, 3, 'rgba(255,255,255,0.1)', 0, 1);
  S('r', 46, 59, 8, 5, '#334155', 0.8);
  S('r', 47, 54, 6, 2.5, away ? STATION_LED.idle : (STATION_LED[st] || STATION_LED.idle), 0, 1);
  S('r', 36, 63, 28, 7, '#e2e8f0', 0.9, 2);
  for (const x of [38, 42.2, 46.4, 50.6, 54.8, 59]) S('r', x, 65, 2.4, 1.6, '#b5a89a');
  S('e', 68, 63, 6, 7, '#e2e8f0', 0.8);
  if (text) drawStationPlaque(text, dot);
}

// The name plaque under a desk: a cream board with a brown edge, a status dot and the name (Nunito 10, as in the design). The design's Plaque
// keeps 14 design px either side of the name, the dot in the left one; without a dot (the receptionist) the name sits in the middle.
function drawStationPlaque(text, dot, y = 98) {
  ctx.font = '800 10px ' + FONT;
  const w = Math.round(ctx.measureText(text).width) + 28, x = 50 - w / 2;
  stationShape(['r', x, y, w, 16, TOWN.signFill, 1, 4], TOWN.signEdge);
  if (dot) stationShape(['e', x + 5, y + 5, 6, 6, dot, 0.75]);
  ctx.fillStyle = TOWN.signText; ctx.textAlign = 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(text, x + (dot ? 20 : 14), y + 8.5);
}

// The receptionist's counter in the Lobby (Penpot "reception-desk"), in the frame of a station, with her plaque right under it.
function drawReceptionCounter(text) {
  stationShape(['r', -5, 46, 110, 34, '#8a5a38', 1.5, 4]);
  stationShape(['r', -1, 50, 102, 12, '#a87248', 0, 3]);
  if (text) drawStationPlaque(text, null, 84); // her plaque has no status dot (the design)
}

// The status bubble beside a head (Penpot "StatusBubble / …", 28 x 18): three dots while working, "!" while waiting, a tick when done,
// "z" when idle. (x, y) is its top left in screen px, s the size of a design px; `bang` the opacity of the "!" (it blinks).
const STATUS_BUBBLE = { working: ['#ffffff', '#3b82f6'], waiting: ['#f5b301', '#8a5a00'], done: ['#ffffff', '#22c55e'], idle: ['#ffffff', '#8b93a1'] };
function drawStatusBubble(st, x, y, s, bang) {
  const c = STATUS_BUBBLE[st];
  if (!c) return;
  ctx.save();
  ctx.translate(x, y); ctx.scale(s, s);
  rr(0, 0, 28, 18, 9); ctx.fillStyle = c[0]; ctx.fill(); ctx.lineWidth = 1.5; ctx.strokeStyle = c[1]; ctx.stroke();
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (st === 'working') for (const dx of [8, 14, 20]) { ctx.beginPath(); ctx.arc(dx, 9, 2, 0, TAU); ctx.fillStyle = c[1]; ctx.fill(); }
  else if (st === 'waiting') { ctx.globalAlpha = bang; ctx.font = '800 13px ' + FONT; ctx.fillStyle = '#4a3000'; ctx.fillText('!', 14, 9.5); }
  else if (st === 'done') {
    ctx.beginPath(); ctx.moveTo(9.9, 9.3); ctx.lineTo(12.5, 11.9); ctx.lineTo(18.1, 6.4);
    ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = c[1]; ctx.stroke();
  } else { ctx.font = '800 12px ' + FONT; ctx.fillStyle = '#8a7d6e'; ctx.fillText('z', 14, 8.5); }
  ctx.restore();
}

// A rounded rectangle lying on the floor between two world corners (the straight view), with an optional ink edge: the flat furniture
// of the design (rugs, sofas, the pantry) is drawn with it.
function townRect(x0, y0, x1, y1, r, fill, lw, ink) {
  const a = pj(x0, y0, 0), b = pj(x1, y1, 0);
  stationShape(['r', Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), fill, lw, r], ink);
}

// The same for an ellipse (the round rug, the plants).
function townEllipse(x0, y0, x1, y1, fill, lw, ink) {
  const a = pj(x0, y0, 0), b = pj(x1, y1, 0);
  stationShape(['e', Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1]), fill, lw], ink);
}

const PLAN_KX = 1.5, PLAN_KY = 1.563; // world units per design px of the floor plan (across, down)

// A bush of the design: a dark base with its ink edge, a lighter middle and a highlight (three ellipses). (x, y): the top left of the base
// (34 x 18 design px) in world units.
function townBush(x, y) {
  const L = TOWN.leaf, X = PLAN_KX, Y = PLAN_KY;
  townEllipse(x, y, x + 34 * X, y + 18 * Y, L[0], 1, TOWN.leafInk);
  townEllipse(x + 6 * X, y - 4 * Y, x + 32 * X, y + 12 * Y, L[1]);
  townEllipse(x + 14 * X, y - 1 * Y, x + 24 * X, y + 5 * Y, L[3]);
}

// A tree of the design, outside above the roof: a trunk under a crown of three ellipses. (x, y): the top left of the crown's base in screen
// px, u: the size of a design px (as for the back wall).
function townTree(x, y, u) {
  const L = TOWN.leaf;
  stationShape(['r', x + 10 * u, y + 18 * u, 8 * u, 14 * u, TOWN.trunk, 1, 2 * u]);
  stationShape(['e', x, y, 28 * u, 24 * u, L[0], 1], TOWN.leafInk);
  stationShape(['e', x + 4 * u, y - 8 * u, 24 * u, 22 * u, L[1]]);
  stationShape(['e', x + 9 * u, y - 5 * u, 12 * u, 10 * u, L[2]]);
}
