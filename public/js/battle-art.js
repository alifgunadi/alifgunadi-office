'use strict';

// ---------- duel pet art: the twelve pets drawn for the duel screen (no global state, nothing from the office dragon) ----------
// Each pet is drawn in an 80 x 80 box with its feet at (40, 74), from the front (the opponent) or from behind (only the player's pet), with the eyes of a
// pose: idle | attack | hit | ko. Every shape gets a soft gradient with the light from the top left (the colours of shadeStops() in shading.js) and a thin ink
// outline. battleArtSprite() bakes one pose at the size it is shown in, so the edges stay sharp and smooth, and caches it. Nothing here reads the office, so two
// pets can be drawn at once and the office dragon is never touched. Needs shading.js (`shadeStops`, `parseShadeColor`).

const BATTLE_ART_SIZE = 80;
const BATTLE_ART_FEET = [40, 74];
const BATTLE_ART_INK = '#2b1b17', BATTLE_ART_BONE = '#eadfc6', BATTLE_ART_LINE = 0.9;
const BATTLE_ART_EL = Object.freeze({ water: '#3d8bd9', fire: '#e8602c', metal: '#9fabb8', nature: '#5fa85a', wind: '#8ad4ea', earth: '#a8763c' });
const BATTLE_ART_POSES = Object.freeze(['idle', 'attack', 'hit', 'ko']);
const battleArtCache = new Map();
let baMirrored = false;           // on while the mirrored half of a shape is drawn (baBoth)
const BATTLE_ART_CACHE_MAX = 12;  // eight poses are in use at a time; a bitmap can be a few MB on a big screen
const BATTLE_ART_MAX_PX = 1280;   // a bitmap is never wider than this, however big the screen is

// Fills the current path as a ball: a highlight up and to the left, darker at the rim. The gradient follows the ellipse. A tiny shape or a see-through colour stays flat.
function baFillBall(c, col, cx, cy, rx, ry) {
  const s = Math.max(rx, ry) < 1.6 ? null : shadeStops(col);
  if (!s) { c.fillStyle = col; c.fill(); return; }
  c.save();
  c.translate(cx, cy); c.scale(rx, ry);
  const g = c.createRadialGradient(baMirrored ? 0.35 : -0.35, -0.4, 0, 0, 0, 1.2);
  g.addColorStop(0, s.hi); g.addColorStop(0.55, s.mid); g.addColorStop(1, s.lo);
  c.fillStyle = g; c.fill();
  c.restore();
}
// A fill or stroke style over a box, light at its top left.
function baLinear(c, col, x0, y0, x1, y1) {
  const s = Math.max(x1 - x0, y1 - y0) < 2 ? null : shadeStops(col);
  if (!s) return col;
  const g = c.createLinearGradient(baMirrored ? x1 : x0, y0, baMirrored ? x0 : x1, y1);
  g.addColorStop(0, s.hi); g.addColorStop(0.5, s.mid); g.addColorStop(1, s.lo);
  return g;
}
function baOutline(c) { c.lineWidth = BATTLE_ART_LINE; c.lineJoin = 'round'; c.strokeStyle = BATTLE_ART_INK; c.stroke(); }
function baBounds(pts) {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

function baE(c, x, y, rx, ry, fill) {
  c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
  baFillBall(c, fill, x, y, rx, ry); baOutline(c);
}
function baR(c, x, y, w, h, fill, r) {
  c.beginPath(); c.roundRect(x, y, w, h, r === undefined ? 2 : r);
  c.fillStyle = baLinear(c, fill, x, y, x + w, y + h); c.fill(); baOutline(c);
}
function baLine(c, pts, col, w) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  const b = baBounds(pts), h = w / 2;
  c.strokeStyle = w < 2 ? col : baLinear(c, col, b[0] - h, b[1] - h, b[2] + h, b[3] + h); // a thin line stays flat
  c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}

// A filled shape from an SVG path with absolute M, L, Q and Z commands only (its numbers are x y pairs, which give the box of the gradient).
function baS(c, d, fill) {
  const n = d.match(/-?\d+(\.\d+)?/g).map(Number), pts = [], path = new Path2D(d);
  for (let i = 0; i < n.length; i += 2) pts.push([n[i], n[i + 1]]);
  c.fillStyle = baLinear(c, fill, ...baBounds(pts)); c.fill(path);
  c.lineWidth = BATTLE_ART_LINE; c.lineJoin = 'round'; c.strokeStyle = BATTLE_ART_INK; c.stroke(path);
}
// Draws the left half of something twice, the second time mirrored about x = 40. The light stays at the top left.
function baBoth(c, draw) {
  draw();
  c.save(); c.translate(BATTLE_ART_SIZE, 0); c.scale(-1, 1);
  baMirrored = true;
  try { draw(); } finally { baMirrored = false; c.restore(); }
}
// A soft round spot: the colour ('r,g,b') in the middle, nothing at the rim.
function baGlow(c, x, y, rx, ry, rgb, a) {
  c.save();
  c.translate(x, y); c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, 'rgba(' + rgb + ',' + a + ')'); g.addColorStop(0.55, 'rgba(' + rgb + ',' + a * 0.55 + ')'); g.addColorStop(1, 'rgba(' + rgb + ',0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, Math.PI * 2); c.fill();
  c.restore();
}
const baRgb = (hex) => parseShadeColor(hex).join(',');
// A limb with an ink outline, and a glowing crack.
function baLimb(c, pts, col, w) { baLine(c, pts, BATTLE_ART_INK, w + BATTLE_ART_LINE * 2); baLine(c, pts, col, w); }
function baCrack(c, pts, col, w) {
  c.save(); c.globalAlpha *= 0.35; baLine(c, pts, col, w * 3.2); c.restore();
  baLine(c, pts, col, w); baLine(c, pts, '#fff3c4', w * 0.4);
}
// n claws side by side from x to the right, w wide each, pointing down.
function baClaws(c, x, y, n, w, len, fill) {
  for (let i = 0; i < n; i++) { const a = x + i * w; baS(c, 'M' + a + ' ' + y + ' L' + (a + w) + ' ' + y + ' Q' + (a + w * 0.7) + ' ' + (y + len * 0.7) + ' ' + (a + w * 0.2) + ' ' + (y + len) + ' Q' + (a - w * 0.1) + ' ' + (y + len * 0.5) + ' ' + a + ' ' + y + ' Z', fill || BATTLE_ART_BONE); }
}

// One glaring eye of width w: a slanted wedge that glows, with a slit pupil and a heavy brow. s: 1 when its outer corner is on the right, -1 on the left.
function baEye(c, x, y, w, s, pose, col) {
  const at = (dx, dy) => [x + s * dx * w, y + dy * w];
  if (pose === 'ko') { baLine(c, [at(-0.5, 0.15), at(0.5, 0)], BATTLE_ART_INK, 1.5); return; }
  if (pose === 'hit') { baLine(c, [at(0.5, -0.4), at(-0.4, 0), at(0.5, 0.35)], BATTLE_ART_INK, 1.5); return; }
  const hot = pose === 'attack';
  baGlow(c, x, y, w * (hot ? 1.6 : 1.3), w * (hot ? 1.2 : 1), baRgb(col), hot ? 0.8 : 0.6);
  const a = at(-0.6, 0.28), b = at(0.65, -0.42), d = at(0.5, 0.42), m = at(-0.05, 0.62);
  c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.quadraticCurveTo(d[0], d[1], m[0], m[1]); c.closePath();
  c.fillStyle = hot ? '#fffbe0' : col; c.fill(); baOutline(c);
  if (!hot) { c.fillStyle = BATTLE_ART_INK; c.beginPath(); c.ellipse(x + s * w * 0.08, y + w * 0.12, w * 0.1, w * 0.3, 0, 0, Math.PI * 2); c.fill(); }
  baLine(c, [at(-0.75, 0.12), at(0.8, -0.62)], BATTLE_ART_INK, w * 0.26);
}
function baEyes(c, x, y, gap, w, pose, col) { for (const s of [-1, 1]) baEye(c, x + s * gap / 2, y, w, s, pose, col); }

// A mouth 2w wide with fangs: a snarl, wide open in an attack, shut tight when hurt.
function baJaw(c, x, y, w, pose) {
  if (pose === 'hit' || pose === 'ko') { baLine(c, [[x - w * 0.8, y + w * 0.35], [x - w * 0.3, y + w * 0.1], [x + w * 0.2, y + w * 0.35], [x + w * 0.8, y + w * 0.1]], BATTLE_ART_INK, 1.3); return; }
  const h = w * (pose === 'attack' ? 1.7 : 0.95);
  c.beginPath(); c.moveTo(x - w, y - w * 0.15); c.quadraticCurveTo(x, y + w * 0.25, x + w, y - w * 0.15);
  c.quadraticCurveTo(x + w * 0.8, y + h, x, y + h); c.quadraticCurveTo(x - w * 0.8, y + h, x - w, y - w * 0.15); c.closePath();
  c.fillStyle = '#6b0f1a'; c.fill(); baOutline(c);
  const tooth = (tx, ty, tw, tl) => { c.beginPath(); c.moveTo(x + tx - tw, y + ty); c.lineTo(x + tx + tw, y + ty); c.lineTo(x + tx, y + ty + tl); c.closePath(); c.fillStyle = '#fbf3dc'; c.fill(); c.lineWidth = 0.5; c.strokeStyle = BATTLE_ART_INK; c.stroke(); };
  for (const s of [-1, 1]) {
    tooth(s * w * 0.62, w * 0.02, w * 0.17, w * 0.72);
    tooth(s * w * 0.22, w * 0.08, w * 0.13, w * 0.34);
    if (pose === 'attack') tooth(s * w * 0.42, h * 0.86, w * 0.14, -w * 0.5);
  }
}

// The opponents look at the viewer; the dragon is seen from behind with its head turned to the opponent.
const BATTLE_ART_DRAW = {
  obsidrakeBack(c, p) {
    const hide = '#353a54', dark = '#232638', lava = '#ff7a2a';
    baBoth(c, () => { // wings: membrane, finger bones, arm, claw
      baS(c, 'M30 43 Q22 24 11 9 Q2 18 1 35 Q6 32 9 45 Q13 40 17 55 Q22 48 31 58 Z', '#96203a');
      baLine(c, [[11, 9], [2, 33]], '#561024', 1.3); baLine(c, [[11, 9], [9, 43]], '#561024', 1.3); baLine(c, [[11, 9], [17, 53]], '#561024', 1.3);
      baS(c, 'M32 45 Q24 25 12 7 L8 11 Q19 28 25 46 Z', dark);
      baS(c, 'M8 11.5 Q6 6 1 3 Q9 0.5 13 8 Z', BATTLE_ART_BONE);
    });
    baBoth(c, () => { baS(c, 'M27 52 Q14 58 17 72 L35 73 Q39 62 34 53 Z', hide); baClaws(c, 15, 71, 4, 4.6, 6.5); });
    baS(c, 'M19 42 Q22 31 40 31 Q58 31 61 42 Q58 54 52 63 Q47 71 40 71 Q33 71 28 63 Q22 54 19 42 Z', hide);
    baBoth(c, () => { baE(c, 25, 42, 8, 8.5, '#434968'); baCrack(c, [[33, 45], [28, 50], [31, 55], [28, 60]], lava, 1); baCrack(c, [[23, 39], [26, 42], [23, 46]], lava, 0.8); });
    baS(c, 'M31 40 Q31 28 34 21 L47 25 Q46 33 51 40 Q41 45 31 40 Z', hide);
    baS(c, 'M45 11 Q38 9 33 1 Q32 10 39 15 Z', '#a89a7c');                      // far horn
    if (p === 'attack') { baGlow(c, 58, 25, 17, 12, '255,122,42', 0.95); baS(c, 'M43 25 L56 31 Q51 36 42 32 Z', dark); baS(c, 'M46 23 L62 21 L56 30 Z', '#ffd36a'); } else baS(c, 'M42 24 L60 21 Q58 27 47 30 Z', dark);
    baS(c, 'M32 23 Q32 11 43 10 L50 11 Q58 13 65 18 Q65 21 62 22 L50 24 Q45 30 36 30 Z', '#3d4260');
    for (const [x, l] of [[61, 4.5], [56.5, 3], [52.5, 4]]) baS(c, 'M' + (x - 1.4) + ' 21.6 L' + (x + 1.4) + ' 21.4 L' + x + ' ' + (21.5 + l) + ' Z', BATTLE_ART_BONE);
    baS(c, 'M37 20 Q22 21 15 5 Q25 14 42 13 Z', '#d6c8a6');                 // near horn, swept back
    baS(c, 'M44 12 L49 6 L51 12 Z', dark);
    baEye(c, 49.5, 16.5, 5.6, -1, p, '#ffb02e');
    baE(c, 62, 18.6, 0.9, 0.6, BATTLE_ART_INK);
    for (const [y, w, h] of [[36, 3.4, 9], [44, 4.2, 11], [52, 4.4, 11], [60, 3.8, 9]]) baS(c, 'M' + (40 - w) + ' ' + y + ' Q40 ' + (y - h * 0.4) + ' 40 ' + (y - h) + ' Q41 ' + (y - h * 0.4) + ' ' + (40 + w) + ' ' + y + ' Q40 ' + (y + 3) + ' ' + (40 - w) + ' ' + y + ' Z', '#5b6186');
    baS(c, 'M34 62 Q37 72 50 73 Q61 73 66 64 L70 67 Q64 79 49 79 Q31 78 29 65 Z', hide); // tail
    baS(c, 'M64 66 L61 56 L70 59 L78 53 L76 66 Q73 71 68 70 Z', '#c22f2a');
  },
  vanekite(c, p) {
    const E = BATTLE_ART_EL, blue = '#2f56a8', navy = '#1d3468';
    baBoth(c, () => {
      baS(c, 'M32 38 Q20 18 2 5 Q2 15 5 20 L1 21 Q3 29 8 32 L4 35 Q8 42 14 43 L11 47 Q20 54 32 54 Z', navy);
      baS(c, 'M32 39 Q22 24 8 14 Q10 23 14 27 L11 29 Q15 36 20 38 L18 42 Q24 48 32 50 Z', E.wind);
      baS(c, 'M32 38 Q22 24 5 8 Q18 14 33 30 Z', blue);
      baS(c, 'M39 58 L25 78 L34 74 L40 66 Z', blue);
    });
    baBoth(c, () => { baS(c, 'M31 56 L29 68 L37 68 L38 58 Z', '#e09a26'); baClaws(c, 27, 67, 4, 3, 8, '#2b1b17'); });
    baS(c, 'M26 40 Q28 30 40 30 Q52 30 54 40 Q52 55 40 65 Q28 55 26 40 Z', '#e4eaf4');
    baS(c, 'M26 39 Q40 28 54 39 L50 50 L45 44 L40 53 L35 44 L30 50 Z', blue);
    baS(c, 'M33 17 L25 5 L36 10 L40 0 L44 10 L55 5 L47 17 Z', E.fire);
    baS(c, 'M27 27 Q28 13 40 13 Q52 13 53 27 L47 34 L40 38 L33 34 Z', blue);
    baBoth(c, () => baS(c, 'M29 27 L38 27 L37 34 L33 33 Z', '#f4f6fa'));
    if (p === 'attack') baS(c, 'M35 32 L45 32 L43 42 L37 42 Z', '#6b0f1a');
    baS(c, 'M34 27 Q40 21 46 27 Q45 33 40 41 Q35 33 34 27 Z', '#f2b035');
    baEyes(c, 40, 23, 13, 6.4, p, '#ffe04a');
  },
  abacowl(c, p) {
    const E = BATTLE_ART_EL, steel = '#8995a5', dark = '#3b4552';
    baBoth(c, () => {
      baS(c, 'M27 34 Q12 30 3 12 L2 28 L7 28 L3 42 L10 39 L8 54 L15 48 L16 63 L28 56 Z', '#5c6877');
      baLine(c, [[7, 28], [22, 38]], dark, 1); baLine(c, [[10, 39], [23, 45]], dark, 1); baLine(c, [[15, 48], [24, 52]], dark, 1);
      baS(c, 'M27 34 Q14 30 3 12 Q14 20 30 28 Z', '#aab6c4');
    });
    baBoth(c, () => { baS(c, 'M27 62 L25 71 L38 71 L38 64 Z', dark); baClaws(c, 24, 70, 4, 3.6, 7, '#c9d2dc'); });
    baS(c, 'M21 40 Q40 28 59 40 Q60 56 49 69 Q40 73 31 69 Q20 56 21 40 Z', steel);
    baS(c, 'M27 45 L53 45 L48 65 L32 65 Z', '#1f2630');
    for (let r = 0; r < 3; r++) { // the abacus in the chest glows
      const y = 49 + r * 5.6, w = 11 - r * 1.8;
      baLine(c, [[40 - w, y], [40 + w, y]], '#6d7888', 0.8);
      for (let k = -2; k <= 2; k++) { const x = 40 + k * (w / 2.6) + (r % 2 ? 1.4 : -1.4); baGlow(c, x, y, 3.4, 3.4, r % 2 ? '138,212,234' : '255,190,70', 0.5); baE(c, x, y, 1.6, 2, r % 2 ? E.wind : '#f0b43c'); }
    }
    baS(c, 'M18 26 Q20 15 40 16 Q60 15 62 26 Q60 40 40 43 Q20 40 18 26 Z', '#aab6c4');
    baBoth(c, () => { baE(c, 30.5, 28, 8, 7.4, '#1f2630'); baE(c, 21, 31, 1, 1, dark); baE(c, 24, 36, 1, 1, dark); });
    baEyes(c, 40, 28, 19, 9.5, p, '#ffc22e');
    baBoth(c, () => baS(c, 'M40 26 Q28 22 20 20 Q14 11 13 1 Q24 7 32 15 Q37 18 40 21 Z', dark)); // horned brow
    if (p === 'attack') baS(c, 'M35 35 L45 35 L43 47 L37 47 Z', '#6b0f1a');
    baS(c, 'M35 30 Q40 26 45 30 Q44 38 40 45 Q36 38 35 30 Z', '#e8602c');
  },
  rootrace(c, p) {
    const bark = '#5a4022';
    baLimb(c, [[60, 62], [72, 58], [76, 44], [71, 32]], '#6b4a26', 4);           // root tail with thorns
    baS(c, 'M68 34 L68 21 L75 31 Z', BATTLE_ART_BONE); baS(c, 'M74 46 L79.5 41 L77 50 Z', BATTLE_ART_BONE);
    [[34, 40, 13, '#3f7a3b'], [28, 33, 11, '#8a6636'], [22, 25, 9, '#4f9148'], [15, 17, 7, '#a07c46']].forEach(([rx, ry, n, col], row) => { // spiked scales, the back row first
      for (let i = 0; i < n; i++) {
        const t = Math.PI * (1 + (i + 0.5) / n), h = Math.PI / n * 0.62, q = 0.68, at = (a, m) => (40 + Math.cos(a) * rx * m).toFixed(1) + ' ' + (57 + Math.sin(a) * ry * m).toFixed(1);
        baS(c, 'M' + at(t - h, q) + ' L' + at(t, 1.08) + ' L' + at(t + h, q) + ' L' + at(t, q * 0.5) + ' Z', i % 3 === row % 3 ? bark : col);
      }
    });
    baBoth(c, () => { baS(c, 'M24 50 Q8 50 7 64 Q7 70 11 72 L27 72 Q32 62 30 53 Z', '#7a5a30'); baS(c, 'M9 56 L4 49 L15 52 Z', '#3f7a3b'); baClaws(c, 6, 69, 4, 5.4, 10); });
    baS(c, 'M25 48 Q40 36 55 48 Q55 60 48 69 Q40 75 32 69 Q25 60 25 48 Z', '#c39a68');
    baS(c, 'M22 47 L29 38 L40 34 L51 38 L58 47 L48 51 L40 49 L32 51 Z', bark);
    baS(c, 'M36 42 L40 27 L44 42 Q40 45 36 42 Z', BATTLE_ART_BONE);
    baE(c, 40, 59, 3.4, 2.2, '#2b1b17');
    baEyes(c, 40, 53.5, 15, 6, p, '#c8f04a');
    baJaw(c, 40, 64, 6.4, p);
  },
  nimbridge(c, p) {
    const E = BATTLE_ART_EL, white = '#dfe9f5', navy = '#2c4470';
    baBoth(c, () => {
      baS(c, 'M33 46 Q24 24 3 9 Q2 19 5 24 L1 26 Q3 35 9 37 L6 41 Q11 49 17 49 L16 53 Q24 59 34 58 Z', navy);
      baS(c, 'M33 46 Q25 28 8 17 Q11 27 15 31 L12 33 Q17 41 22 42 L21 46 Q26 52 34 53 Z', white);
      baS(c, 'M33 44 Q24 25 3 9 Q20 17 35 38 Z', E.wind);
    });
    baGlow(c, 40, 70, 34, 10, '120,190,255', 0.6);
    for (const [x, y, rx, ry, col] of [[20, 71, 12, 5.5, '#56657e'], [60, 71, 12, 5.5, '#56657e'], [40, 73, 16, 6, '#74859f']]) baE(c, x, y, rx, ry, col); // storm cloud
    baBoth(c, () => { baLimb(c, [[35, 58], [33, 68]], '#e09a26', 2); baClaws(c, 29, 67, 3, 2.8, 6, '#2b1b17'); });
    baS(c, 'M27 48 Q40 36 53 48 Q53 60 40 67 Q27 60 27 48 Z', white);
    baS(c, 'M29 50 L34 56 L37 51 L40 60 L43 51 L46 56 L51 50 Q40 40 29 50 Z', navy);
    baS(c, 'M34 50 Q26 40 34 30 Q39 24 36 15 L47 14 Q51 25 44 33 Q39 41 47 50 Q40 54 34 50 Z', white);
    baS(c, 'M36 46 Q31 40 37 33 Q42 27 40 18 L43 18 Q46 26 41 33 Q36 40 41 47 Z', navy);
    baS(c, 'M43 7 Q54 0 68 2 Q60 5 63 8 Q55 8 58 13 Q51 11 47 17 Z', E.water);
    if (p === 'attack') { baGlow(c, 18, 24, 15, 10, '138,212,234', 0.9); baS(c, 'M36 17 L14 32 L41 21 Z', '#d08a1c'); }
    baS(c, 'M36 9 Q22 13 9 24 Q24 21 38 19 Z', '#f2b035');                       // spear beak, toward the player's pet
    baS(c, 'M33 12 Q35 4 44 5 Q52 8 49 17 Q44 22 35 19 Z', white);
    baS(c, 'M34 9 Q40 2 49 8 L42 12 Z', '#c8322c');
    baEye(c, 40.5, 13.2, 5.8, 1, p, '#5fe3ff');
    baS(c, 'M22 66 L17 73 L21 73 L18 79 L27 71 L23 71 L26 66 Z', '#ffe04a'); baS(c, 'M58 66 L53 73 L57 73 L54 79 L63 71 L59 71 L62 66 Z', '#ffe04a');
  },
  flowtter(c, p) {
    const E = BATTLE_ART_EL, fur = '#5c4130', deep = '#1f5a9c';
    baS(c, 'M46 62 Q66 66 70 40 Q80 54 75 66 Q68 78 46 72 Z', deep);              // tail, a wave with a sharp crest
    baS(c, 'M52 66 Q68 68 71 47 Q74 60 69 67 Q62 73 52 71 Z', E.water);
    baBoth(c, () => { baS(c, 'M29 58 Q18 62 20 73 L37 73 Q41 66 38 60 Z', fur); baClaws(c, 19, 71, 4, 4.4, 6); });
    baS(c, 'M20 40 Q40 28 60 40 Q56 54 51 65 Q40 72 29 65 Q24 54 20 40 Z', fur);
    baS(c, 'M29 42 Q40 36 51 42 Q50 56 40 66 Q30 56 29 42 Z', '#d9bf92');
    baLine(c, [[40, 44], [40, 61]], '#a68a5e', 0.9); baLine(c, [[33, 49], [47, 49]], '#a68a5e', 0.9); baLine(c, [[35, 55], [45, 55]], '#a68a5e', 0.9);
    baBoth(c, () => { // arms with water blades
      baS(c, 'M15 47 Q3 40 2 21 Q12 27 21 41 Z', E.water); baS(c, 'M15 46 Q8 39 6 29 Q13 34 18 42 Z', '#bfe6fb');
      baS(c, 'M27 37 Q12 37 9 50 Q9 59 16 60 Q22 60 22 53 Q24 49 31 47 Z', '#6d4f3a'); baClaws(c, 8.5, 57, 4, 3.6, 7.5);
    });
    baBoth(c, () => baS(c, 'M29 21 L22 10 L36 14 Z', fur));
    baS(c, 'M33 16 Q28 7 33 0 Q36 5 40 1 Q41 5 48 2 Q45 8 51 10 Q47 12 47 17 Q40 13 33 16 Z', E.water);
    baS(c, 'M24 26 Q25 13 40 13 Q55 13 56 26 L58 33 L52 34 Q48 43 40 43 Q32 43 28 34 L22 33 Z', '#76563f');
    baS(c, 'M30 32 Q40 25 50 32 Q49 41 40 42 Q31 41 30 32 Z', '#e8d2a8');
    baE(c, 40, 29.6, 3.4, 2.2, '#2b1b17');
    baEyes(c, 40, 23.5, 15, 6.6, p, '#5fe3ff');
    baLine(c, [[50, 15], [47, 20]], '#e8b9a0', 1.1); baLine(c, [[51.5, 26.5], [50.5, 30]], '#e8b9a0', 1.1); // scar
    baJaw(c, 40, 34.5, 6, p);
  },
  forgelynx(c, p) {
    const E = BATTLE_ART_EL, coat = '#d07a2a', dark = '#6a2c12';
    baGlow(c, 40, 32, 38, 34, '255,120,40', 0.55);
    for (const [r, n, col, off] of [[33, 15, '#c22f1c', 0], [27, 13, E.fire, 0.5], [22, 11, '#ffc23a', 0]]) { // mane of fire
      for (let i = 0; i < n; i++) { const t = Math.PI * (0.92 + 1.16 * (i + off) / (n - 1)), h = 0.17, at = (a, m) => (40 + Math.cos(a) * m).toFixed(1) + ' ' + (35 + Math.sin(a) * m).toFixed(1); baS(c, 'M' + at(t - h, 15) + ' Q' + at(t - h * 0.9, r * 0.75) + ' ' + at(t + 0.06, r) + ' Q' + at(t + h * 0.5, r * 0.7) + ' ' + at(t + h, 15) + ' Z', col); }
    }
    baS(c, 'M17 52 Q22 40 40 40 Q58 40 63 52 Q64 64 55 71 L25 71 Q16 64 17 52 Z', dark);
    baCrack(c, [[40, 52], [37, 57], [42, 61], [39, 67]], '#ff8a2a', 1.3);
    baBoth(c, () => {
      baS(c, 'M27 43 Q12 46 12 59 Q11 67 13 73 L31 73 Q35 60 34 48 Z', coat);
      baS(c, 'M13 55 L23 57 L13 60 Z', dark); baS(c, 'M12.5 63 L22 64 L13 67 Z', dark);
      baClaws(c, 12, 71, 4, 4.8, 7.5);
    });
    baBoth(c, () => { baS(c, 'M22 28 Q15 15 17 3 Q28 9 36 21 Z', coat); baS(c, 'M24 25 Q19 16 20 9 Q27 14 32 21 Z', dark); baS(c, 'M15 10 Q12 5 16 0 Q17 4 21 6 Q20 9 17 12 Z', E.fire); });
    baS(c, 'M21 32 Q22 18 40 18 Q58 18 59 32 L67 44 L56 43 L57 51 L49 48 Q45 56 40 56 Q35 56 31 48 L23 51 L24 43 L13 44 Z', coat);
    baS(c, 'M36 19 L40 29 L44 19 Z', dark); baBoth(c, () => { baS(c, 'M29 20 L35 27 L33 19 Z', dark); baS(c, 'M20 38 L28 40 L19 42 Z', dark); });
    baS(c, 'M30 41 Q40 33 50 41 Q49 53 40 54 Q31 53 30 41 Z', '#f4e0b8');
    baS(c, 'M36 37 L44 37 L40 42 Z', '#2b1b17');
    baEyes(c, 40, 33, 17, 7.4, p, '#ffe94a');
    baJaw(c, 40, 45.5, 6.6, p);
  },
  pixifly(c, p) {
    const E = BATTLE_ART_EL, shell = '#33271f';
    baGlow(c, 40, 60, 28, 20, '255,150,40', 0.6);
    baBoth(c, () => { // wings of sharp pixels, swept up and down
      [[25, 27, 9], [17, 21, 9], [17, 30, 8], [9, 14, 8.5], [9, 23, 7.5], [2, 6, 7.5], [2, 15, 6.5], [25, 37, 7], [18, 41, 7.5], [11, 47, 7], [18, 50, 5], [5, 54, 5.5]].forEach(([x, y, s], i) => baR(c, x, y, s, s, ['#3f8f3c', '#8fd14a', '#2f6d34', '#ffb02e'][i % 4], 0.6));
    });
    baS(c, 'M30 50 Q40 44 50 50 Q55 62 40 79 Q25 62 30 50 Z', E.fire);             // abdomen with a sting
    baS(c, 'M37 72 L43 72 L40 79.5 Z', BATTLE_ART_INK);
    baLine(c, [[30, 57], [40, 60], [50, 57]], shell, 2); baLine(c, [[32, 64], [40, 67], [48, 64]], shell, 2);
    baGlow(c, 40, 56, 8, 8, '255,240,150', 0.9);
    baS(c, 'M29 40 Q40 32 51 40 L47 53 L40 57 L33 53 Z', shell);
    baS(c, 'M36 41 L44 41 L40 52 Z', '#8fd14a');
    baBoth(c, () => { baLimb(c, [[32, 42], [24, 49], [27, 56]], shell, 2.4); baS(c, 'M25 54 Q14 58 12 74 Q21 69 30 57 Z', '#d8e88a'); }); // scythes
    baBoth(c, () => { baLimb(c, [[36, 20], [28, 13], [27, 5]], shell, 1.4); baR(c, 24.5, 1.5, 5, 5, E.fire, 0.6); });
    baS(c, 'M27 24 Q30 14 40 17 Q50 14 53 24 L47 35 L40 40 L33 35 Z', '#4a392c');
    baS(c, 'M36 18 L40 10 L44 18 L40 25 Z', '#8fd14a');
    baBoth(c, () => baS(c, p === 'attack' ? 'M35 35 Q26 40 30 48 Q32 42 39 38 Z' : 'M35 35 Q30 41 36 46 Q35 41 39.5 38 Z', BATTLE_ART_BONE)); // mandibles
    baEyes(c, 40, 27, 13, 9, p, '#ffd23a');
  },
  stratamole(c, p) {
    const E = BATTLE_ART_EL, fur = '#4b382b', rock = '#8c6438';
    baS(c, 'M13 68 Q8 34 40 25 Q72 34 67 68 Z', fur);
    baBoth(c, () => { baS(c, 'M9 48 L4 34 L14 37 L16 24 L25 31 L30 22 L33 34 L22 47 Z', rock); baS(c, 'M13 45 L14 38 L22 37 L20 45 Z', '#b58a54'); }); // layered rock on the shoulders
    baS(c, 'M24 41 Q26 24 40 24 Q54 24 56 41 Q52 57 40 57 Q28 57 24 41 Z', '#5f4839');
    baS(c, 'M34 28 L40 5 L46 28 Q40 32 34 28 Z', '#b9c2cd');                      // drill horn
    baLine(c, [[36, 23], [44.4, 20]], '#5c6877', 1.2); baLine(c, [[37.4, 17], [42.8, 14.5]], '#5c6877', 1.2);
    baBoth(c, () => baS(c, 'M38 31 L24 33 L27 27 L36 27 Z', rock));
    baEyes(c, 40, 36, 15, 6.4, p, '#ffb02e');
    for (let i = 0; i < 9; i++) { const t = Math.PI * 2 * i / 9 - Math.PI / 2, at = (a, m) => (40 + Math.cos(a) * m).toFixed(1) + ' ' + (43 + Math.sin(a) * m * 0.8).toFixed(1); baS(c, 'M' + at(t - 0.34, 3) + ' L' + at(t, 7) + ' L' + at(t + 0.34, 3) + ' Z', '#d8707c'); } // star nose
    baE(c, 40, 43, 3.2, 2.6, '#a83e50');
    baJaw(c, 40, 50.5, 7, p);
    baS(c, 'M3 78 L5 66 L15 69 L24 64 L34 68 L46 65 L55 69 L66 64 L76 68 L77 78 Z', '#5a3a20'); baS(c, 'M3 78 L4 72 L18 74 L36 71 L52 75 L66 71 L77 74 L77 78 Z', E.earth); // broken strata
    baBoth(c, () => { baS(c, 'M20 44 Q4 46 4 60 L8 66 L26 66 Q31 56 27 48 Z', '#6d5342'); baClaws(c, 4, 62, 4, 5.8, 15); });
  },
  pipeel(c, p) {
    const E = BATTLE_ART_EL, pipe = '#76859a', dark = '#3d4a5a', deep = '#1f5a9c';
    baGlow(c, 40, 24, 36, 26, '80,190,255', 0.4);
    const coil = [[70, 52, 5], [67, 60, 6.2], [60, 66, 7.4], [51, 69, 8.4], [41, 69.5, 9], [31, 67.5, 9.6], [23, 61.5, 10.2], [21, 53, 10.8], [26, 45, 11.4], [34, 40, 12]]; // pipe segments: centre and half width, from the tail to the neck
    coil.forEach(([x, y, w], i) => {
      const q = coil[Math.max(0, i - 1)], n = coil[Math.min(coil.length - 1, i + 1)];
      c.save(); c.translate(x, y); c.rotate(Math.atan2(n[1] - q[1], n[0] - q[0]) + Math.PI / 2);
      baR(c, -w, -6, w * 2, 12.5, pipe, 4);
      baR(c, -w - 0.8, -1.8, w * 2 + 1.6, 3.6, dark, 1.2);
      baE(c, -w + 2.4, 0, 0.9, 0.9, '#dfe6ee'); baE(c, w - 2.4, 0, 0.9, 0.9, '#dfe6ee');
      c.restore();
    });
    baS(c, 'M64 53 L61 40 L69 45 L78 37 L76 53 Q70 57 64 53 Z', E.water);
    baBoth(c, () => { baS(c, 'M24 24 L4 27 L11 20 L2 13 L13 12 L9 2 L30 13 Z', E.water); baLine(c, [[25, 19], [9, 15]], deep, 1.2); baLine(c, [[25, 22], [11, 25]], deep, 1.2); });
    baS(c, 'M36 11 L40 0 L44 11 Z', E.water);
    baS(c, 'M20 24 Q21 8 40 8 Q59 8 60 24 Q60 42 40 45 Q20 42 20 24 Z', deep);
    baS(c, 'M24 19 Q28 9 40 9 Q52 9 56 19 L46 24 L40 21 L34 24 Z', '#8fa0b5');      // riveted steel brow
    baE(c, 40, 13, 1.2, 1.2, dark); baE(c, 33, 15, 1.2, 1.2, dark); baE(c, 47, 15, 1.2, 1.2, dark);
    baEyes(c, 40, 24, 18, 7.6, p, '#7df3ff');
    baJaw(c, 40, 32, 13, p === 'attack' ? 'idle' : p);
    if (p === 'attack') baGlow(c, 40, 38, 9, 7, '160,240,255', 0.95);
    baCrack(c, [[12, 38], [8, 43], [13, 46], [9, 52]], '#7df3ff', 0.9); baCrack(c, [[64, 31], [70, 34], [66, 38], [72, 42]], '#7df3ff', 0.9);
  },
  silksentry(c, p) {
    const E = BATTLE_ART_EL, shell = '#2b1c3a', plum = '#5a3482';
    for (const pts of [[[2, 4], [40, 30], [78, 4]], [[1, 30], [40, 34], [79, 30]], [[40, 0], [40, 24]], [[12, 11], [40, 8], [68, 11]], [[6, 22], [40, 17], [74, 22]]]) baLine(c, pts, 'rgba(255,255,255,0.5)', 0.8); // web
    baBoth(c, () => { // legs arched high, with barbs
      for (const [k, f] of [[[21, 14], [9, 40]], [[12, 23], [2, 56]], [[10, 37], [5, 73]], [[19, 49], [17, 78]]]) {
        baLimb(c, [[33, 46], k], plum, 3.6); baLimb(c, [k, f], shell, 2.4);
        baS(c, 'M' + (k[0] - 2.4) + ' ' + (k[1] + 1) + ' L' + (k[0] - 1.5) + ' ' + (k[1] - 7) + ' L' + (k[0] + 2.4) + ' ' + k[1] + ' Z', E.nature);
      }
    });
    baE(c, 40, 31, 17, 16, plum);
    baBoth(c, () => { baS(c, 'M26 23 L22 14 L31 18 Z', E.nature); baS(c, 'M33 17 L32 8 L38 15 Z', E.nature); });
    baGlow(c, 40, 27, 11, 12, '130,255,110', 0.5);
    baS(c, 'M33 18 L47 18 L42 27 L48 37 L32 37 L38 27 Z', '#8dff5a');
    baS(c, 'M24 48 Q27 37 40 37 Q53 37 56 48 Q54 60 46 64 L34 64 Q26 60 24 48 Z', shell);
    baBoth(c, () => { baS(c, 'M35 61 Q27 64 31 78 Q38 73 39.5 63 Z', BATTLE_ART_BONE); baE(c, 31.5, 76, 1.2, 1.8, '#8dff5a'); }); // fangs with venom
    baEyes(c, 40, 51, 15, 8, p, '#ff3b30');
    if (p !== 'ko') for (const [x, y, r] of [[36, 43, 1.7], [44, 43, 1.7], [30, 43.5, 1.3], [50, 43.5, 1.3], [37, 57, 1.2], [43, 57, 1.2]]) { baGlow(c, x, y, r * 2.2, r * 2.2, '255,59,48', 0.6); baE(c, x, y, r, r, '#ff5a48'); }
  },
  lockadillo(c, p) {
    const E = BATTLE_ART_EL, steel = '#75818f', dark = '#3b4552';
    for (let i = 0; i < 11; i++) { const t = Math.PI * (1 + (i + 0.5) / 11), at = (a, x, y) => (40 + Math.cos(a) * x).toFixed(1) + ' ' + (47 + Math.sin(a) * y).toFixed(1); baS(c, 'M' + at(t - 0.13, 30, 31) + ' L' + at(t, 39, 45) + ' L' + at(t + 0.13, 30, 31) + ' Z', '#cbd4de'); } // spikes on the rim
    baE(c, 40, 46, 33, 33, steel);
    for (const [r, col] of [[28, '#5c6877'], [22, '#8b98a8']]) baE(c, 40, 47, r, r, col);
    for (let i = 0; i < 9; i++) { const t = Math.PI * (1 + (i + 0.5) / 9); baE(c, 40 + Math.cos(t) * 30.3, 46 + Math.sin(t) * 30.3, 1.3, 1.3, '#dfe6ee'); }
    baGlow(c, 40, 32, 17, 17, '255,200,70', 0.55);
    baE(c, 40, 32, 11.5, 11.5, '#d8a72e'); baE(c, 40, 32, 8, 8, dark);             // vault wheel
    for (let i = 0; i < 3; i++) { const t = Math.PI * i / 3 + 0.3; baLimb(c, [[40 - Math.cos(t) * 10, 32 - Math.sin(t) * 10], [40 + Math.cos(t) * 10, 32 + Math.sin(t) * 10]], '#f0c04a', 1.6); }
    baE(c, 40, 32, 3, 3, '#fff0b0');
    baBoth(c, () => { baS(c, 'M24 50 Q8 50 8 63 L10 73 L28 73 Q32 62 31 54 Z', E.metal); baS(c, 'M8 58 L3 50 L15 52 Z', '#cbd4de'); baLine(c, [[11, 64], [27, 64]], dark, 1.2); baClaws(c, 9, 71, 4, 5, 7.5); });
    baS(c, 'M24 52 Q40 40 56 52 L53 66 Q48 75 40 75 Q32 75 27 66 Z', '#aeb9c6');
    baS(c, 'M20 51 L25 43 L40 46 L55 43 L60 51 L49 55 L40 52 L31 55 Z', dark);
    baEyes(c, 40, 57, 16, 6.8, p, '#ff5a3a');
    baE(c, 37.6, 61.5, 1, 0.7, BATTLE_ART_INK); baE(c, 42.4, 61.5, 1, 0.7, BATTLE_ART_INK);
    baJaw(c, 40, 66, 7.4, p);
    baBoth(c, () => baS(c, 'M33 70 Q22 70 20 57 Q26 63 34 65 Z', BATTLE_ART_BONE)); // tusks
  },
};

function battleArtKey(petId, view) { return petId === 'obsidrake' ? 'obsidrakeBack' : petId; }

// Draws a pet straight into a 2D context whose origin is the top left of an 80 x 80 box.
function battleArtDraw(c, petId, view, pose) {
  const fn = BATTLE_ART_DRAW[battleArtKey(petId, view)];
  if (!fn) return false;
  c.save();
  try { fn(c, BATTLE_ART_POSES.includes(pose) ? pose : 'idle'); } finally { c.restore(); }
  return true;
}

// A bitmap (canvas) of one pet in one pose, px pixels wide and high, cached. Returns null for an unknown pet.
function battleArtSprite(petId, view, pose, px) {
  const size = Math.max(1, Math.min(BATTLE_ART_MAX_PX, Math.round(px))), key = petId + '|' + view + '|' + pose + '|' + size;
  let cv = battleArtCache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = size;
  const c = cv.getContext('2d');
  c.scale(size / BATTLE_ART_SIZE, size / BATTLE_ART_SIZE);
  if (!battleArtDraw(c, petId, view, pose)) return null;
  if (battleArtCache.size >= BATTLE_ART_CACHE_MAX) battleArtCache.delete(battleArtCache.keys().next().value);
  battleArtCache.set(key, cv);
  return cv;
}

// Bakes every pose of a pet ahead of time (called while the transition plays, never during the animation).
function battleArtPrebake(petId, view, px) { for (const pose of BATTLE_ART_POSES) battleArtSprite(petId, view, pose, px); }

// The bitmaps are only needed while the duel screen is open.
function battleArtClear() { battleArtCache.clear(); }
