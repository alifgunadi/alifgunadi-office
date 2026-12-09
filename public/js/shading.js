'use strict';

// ---------- smooth shading for the characters ----------
// The people and the pet were flat fills. While a character is drawn (`shading` is on, see drawAgent in scene.js) the shared helpers
// rr(), circle() and limb() (draw2d.js) and the polygons and blobs of characters.js take their fill from here instead: a soft gradient
// with the light coming from the top left of the screen (lighter there, darker towards the bottom right), a sphere-like one for round
// shapes, a gradient across the width for limbs. Everything else on the page (furniture, bubbles, labels) stays as it was, because the
// switch is only on during drawChar. A colour that is not a plain #rrggbb or rgb(r, g, b) (a gradient, rgba) is used as it is.

let SMOOTH_SHADING = true; // false: the characters are drawn flat again
let TOON_SHADING = false;  // true (with SMOOTH_SHADING on): cel shading instead of soft gradients: hard bands of light, mid and shadow, and an ink outline
const TOON_KEY = 'alifgunadi-office.toon';
try { TOON_SHADING = localStorage.getItem(TOON_KEY) === '1'; } catch { /* storage blocked */ }
const TOON_INK = 'rgba(38,24,28,0.9)', TOON_LINE = 1.15; // outline colour and width (in the units of the character, so it grows with the zoom)
let shading = false;       // on while a character is drawn
let shadeFlip = false;     // that character is mirrored (scale(-k, k)): the light must still come from the left of the screen

const SHADE_HI = 0.26, SHADE_LO = 0.32; // how much lighter the lit side and how much darker the far side are than the colour itself
const shadeCache = new Map();

// Put the three colours on a gradient: soft (smooth) or in hard bands (toon). `bands` are the two places where the colour changes in toon.
function addShadeStops(g, s, bands) {
  if (!TOON_SHADING) { g.addColorStop(0, s.hi); g.addColorStop(0.5, s.mid); g.addColorStop(1, s.lo); return; }
  const a = bands[0], b = bands[1];
  g.addColorStop(0, s.hi); g.addColorStop(a, s.hi); g.addColorStop(a, s.mid); g.addColorStop(b, s.mid); g.addColorStop(b, s.lo); g.addColorStop(1, s.lo);
}

// The outline of the current path in toon mode (nothing otherwise).
function toonInk() {
  if (!shading || !TOON_SHADING) return;
  ctx.lineWidth = TOON_LINE; ctx.lineJoin = 'round'; ctx.strokeStyle = TOON_INK;
  ctx.stroke();
}

function parseShadeColor(c) {
  if (typeof c !== 'string') return null;
  let m = /^#([0-9a-f]{6})$/i.exec(c);
  if (m) { const n = parseInt(m[1], 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  m = /^rgb\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*\)$/.exec(c);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

// The three colours of a shade: lit side, the colour itself, far side. null when the colour cannot be shaded. amount scales both ends.
function shadeStops(col, amount = 1) {
  const key = typeof col === 'string' ? col + '|' + amount : null;
  if (key && shadeCache.has(key)) return shadeCache.get(key);
  const rgb = parseShadeColor(col);
  let out = null;
  if (rgb) {
    const to = (f) => 'rgb(' + rgb.map((v) => Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f)).join(',') + ')';
    out = { hi: to(SHADE_HI * amount), mid: to(0), lo: to(-SHADE_LO * amount) };
  }
  if (key) shadeCache.set(key, out);
  return out;
}

// A linear gradient over the box (x0, y0)-(x1, y1), light at the top left. Used as a fill style.
function shadeLinear(col, x0, y0, x1, y1) {
  if (!shading) return col;
  if (Math.min(Math.abs(x1 - x0), Math.abs(y1 - y0)) < 3.2) return col; // too small to show a gradient
  const s = shadeStops(col);
  if (!s) return col;
  const g = ctx.createLinearGradient(shadeFlip ? x1 : x0, y0, shadeFlip ? x0 : x1, y1);
  addShadeStops(g, s, [0.24, 0.62]);
  return g;
}

// A radial gradient for a round shape with centre (cx, cy) and radii rx, ry: a highlight up and to the left, darker at the rim.
function shadeRadial(col, cx, cy, rx, ry) {
  if (!shading || Math.max(rx, ry) < 1.6) return col;
  const s = shadeStops(col);
  if (!s) return col;
  const R = Math.max(rx, ry) * 1.25, lx = shadeFlip ? 0.3 : -0.3;
  const g = ctx.createRadialGradient(cx + lx * rx, cy - 0.35 * ry, 0, cx, cy, R);
  if (TOON_SHADING) addShadeStops(g, s, [0.3, 0.64]);
  else { g.addColorStop(0, s.hi); g.addColorStop(0.55, s.mid); g.addColorStop(1, s.lo); }
  return g;
}

// A stroke style for a limb from (x0, y0) to (x1, y1) with width w: the gradient runs across the width, so the lit side is the one
// that faces the top left of the screen and the colour stays the same along the limb.
function shadeLimb(col, x0, y0, x1, y1, w) {
  if (!shading || w < 3) return col;
  const s = shadeStops(col);
  if (!s) return col;
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
  if (len < 0.001) return col;
  let nx = -dy / len, ny = dx / len;
  const toLight = shadeFlip ? nx - ny : -(nx + ny); // > 0 when this normal points up and to the left of the screen (mirrored: x is reversed)
  if (toLight < 0) { nx = -nx; ny = -ny; }
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, h = w / 2;
  const g = ctx.createLinearGradient(mx + nx * h, my + ny * h, mx - nx * h, my - ny * h);
  addShadeStops(g, s, [0.3, 0.64]);
  return g;
}

// Fill the current path with a shaded colour: a blob (ellipse-like) or a box-like shape.
function fillBlob(col, cx, cy, rx, ry) { ctx.fillStyle = shadeRadial(col, cx, cy, rx, ry); ctx.fill(); toonInk(); }
function fillLin(col, x0, y0, x1, y1) { ctx.fillStyle = shadeLinear(col, x0, y0, x1, y1); ctx.fill(); toonInk(); }

// The soft contact shadow under a standing character: a radial fade instead of a flat ellipse. Local coordinates of the character.
function groundBlob(x, y, rx, ry) {
  if (!SMOOTH_SHADING || TOON_SHADING) {
    ctx.fillStyle = 'rgba(31,42,55,0.18)';
    ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, TAU); ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, 'rgba(31,42,55,0.30)'); g.addColorStop(0.55, 'rgba(31,42,55,0.17)'); g.addColorStop(1, 'rgba(31,42,55,0)');
  ctx.fillStyle = g;
  ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
  ctx.restore();
}

// The same fade on the floor of the world for something drawn in world coordinates (the pet): an ellipse with semi-axes a along the
// unit vector fw and b along rt, centred on (cx, cy).
function floorBlob(cx, cy, fw, rt, a, b) {
  const o = shadowOffset(5), x = cx + o[0], y = cy + o[1], pts = [];
  for (let i = 0; i < 20; i++) {
    const t = (i / 20) * TAU, u = Math.cos(t) * a, v = Math.sin(t) * b;
    pts.push(pj(x + fw[0] * u + rt[0] * v, y + fw[1] * u + rt[1] * v, 0));
  }
  if (TOON_SHADING) { fillPoly(pts, 'rgba(31,42,55,0.2)'); return; } // a flat shadow, with a hard edge
  const c = pj(x, y, 0);
  let R = 1;
  for (const p of pts) R = Math.max(R, Math.hypot(p[0] - c[0], p[1] - c[1]));
  const g = ctx.createRadialGradient(c[0], c[1], 0, c[0], c[1], R);
  g.addColorStop(0, 'rgba(31,42,55,0.30)'); g.addColorStop(0.6, 'rgba(31,42,55,0.16)'); g.addColorStop(1, 'rgba(31,42,55,0)');
  fillPoly(pts, g);
}

// The fill of one face of a box (see box() in projection.js) when the box asks for o.smooth: a vertical gradient over the face
// (lighter along its top edge, darker along its bottom edge); amount is how strong, since the top face needs less than the sides.
function smoothFace(pts, col, amount) {
  const s = shadeStops(col, amount);
  if (!s) return col;
  let y0 = Infinity, y1 = -Infinity;
  for (const p of pts) { if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; }
  if (!(y1 - y0 > 0.5)) return col;
  const g = ctx.createLinearGradient(0, y0, 0, y1);
  addShadeStops(g, s, [0.3, 0.7]);
  return g;
}

// The on/off item of the gear menu (the choice is kept in localStorage).
if (typeof document !== 'undefined') {
  const toonBtn = document.getElementById('btn-toon');
  if (toonBtn) {
    toonBtn.setAttribute('aria-checked', String(TOON_SHADING));
    toonBtn.addEventListener('click', () => {
      TOON_SHADING = !TOON_SHADING;
      try { localStorage.setItem(TOON_KEY, TOON_SHADING ? '1' : '0'); } catch { /* storage blocked */ }
      toonBtn.setAttribute('aria-checked', String(TOON_SHADING));
      if (typeof renderNow === 'function' && typeof booted !== 'undefined' && booted) renderNow();
    });
  }
}
