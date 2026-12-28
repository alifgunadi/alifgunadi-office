'use strict';

// ---------- duel scene: the transition into the duel screen and the canvas with two big pets (PET art: battle-art.js) ----------
// The opponent stands on the top right platform seen from the front, the player's pet on the bottom left seen from behind. The canvas fills the scene box at the
// resolution of the screen; bsceneView() (pure, tested in Node) says where everything goes for a size. Sizes and offsets of the pets are in units of a 480 x 320
// board, `u` CSS pixels each. A ResizeObserver lays the scene out again when the box changes with the window (the bar below it keeps one height). The scene draws only while
// something moves (slide-in, an attack, a hit, a KO); between two turns nothing runs. With reduced motion nothing slides, lunges or shakes: a pose changes and a
// fade replaces the wipe. Needs battle-art.js, shading.js (`shadeStops`), core.js (`reduced`).

const BSCENE_W = 480, BSCENE_H = 320;
const BSCENE_NARROW_W = 700;       // up to this width (the media query of the duel in app.css) the player's pet stands above its HP panel instead of beside it
const BSCENE_MAX_PIXELS = 3840 * 2160;
const BSCENE_FLASH_MS = 300, BSCENE_WIPE_MS = 450, BSCENE_SLIDE_MS = 450, BSCENE_FADE_MS = 300;
const BSCENE_ANIM_MS = { attack: 360, hit: 420, ko: 650, heal: 420, guard: 380, buff: 380, debuff: 380, run: 420 };
const BSCENE_RING = { heal: '#4ade80', guard: '#93c5fd', buff: '#fcd34d', debuff: '#fca5a5' };

const bscene = { cv: null, c: null, fx: null, on: false, raf: 0, pets: [null, null], anim: null, slide: 1, bg: null, timers: [], view: null, foeElement: '', observer: null };

// The layout for a scene of W x H CSS pixels: k canvas pixels per CSS pixel, the unit u, the horizon, and where the feet of the pets are and how big they are.
function bsceneView(W, H, ratio) {
  const u = Math.min(W / BSCENE_W, H / BSCENE_H), k = Math.min(ratio, 2, Math.sqrt(BSCENE_MAX_PIXELS / (W * H)));
  let meY = H * 0.915, foeY = H * 0.5375;
  if (W <= BSCENE_NARROW_W) {
    meY = Math.max(H - 112 - 30 * u, Math.min(H * 0.915, 222 * u)); // clear of the HP panel, but never with the head above the top edge
    foeY = Math.max(meY * 0.56, Math.min(meY, 150 * u));
  }
  return { W, H, k, u, horizon: foeY - 14 * u, me: { x: W * 0.3125, y: meY, scale: 3 * u }, foe: { x: W * 0.7333, y: foeY, scale: 2 * u } };
}
function bsceneSpritePx(v, base) { return Math.round(BATTLE_ART_SIZE * base.scale * v.k); }

// The arena at dusk: a low sun behind jagged mountains, cracked ground, boulders and two rock slabs. Built once per size, always the same (the noise is fixed).
const bsceneNoise = (n) => { const x = Math.sin(n * 127.1 + 11.7) * 43758.5453; return x - Math.floor(x); };

// A row of peaks along the horizon, each with the side that faces the sun lit. h: height in units, len: distance between peaks in units.
function bsceneMountains(c, v, h, len, seed, body, lit) {
  const { W, u, horizon } = v, step = len * u, n = Math.ceil(W / step) + 1, sun = W * 0.52;
  for (let i = -1; i <= n; i++) {
    const x = (i + bsceneNoise(seed + i) * 0.5) * step, top = horizon - h * (0.55 + 0.45 * bsceneNoise(seed + i + 40)) * u, half = step * (0.75 + 0.35 * bsceneNoise(seed + i + 80));
    const s = x < sun ? 1 : -1, ridge = x + s * half * 0.12, midY = top + (horizon - top) * 0.45;
    c.beginPath(); c.moveTo(x - half, horizon + 1); c.lineTo(x - half * 0.42, midY + 3 * u); c.lineTo(x, top); c.lineTo(x + half * 0.38, midY - 2 * u); c.lineTo(x + half, horizon + 1); c.closePath();
    c.fillStyle = body; c.fill();
    c.beginPath(); c.moveTo(x, top); c.lineTo(x + s * half * (s > 0 ? 0.38 : 0.42), midY + (s > 0 ? -2 : 3) * u); c.lineTo(x + s * half, horizon + 1); c.lineTo(ridge + s * half * 0.3, horizon + 1); c.lineTo(ridge, midY); c.closePath();
    c.fillStyle = lit; c.fill();
  }
}

// An angular boulder standing on (x, y), r wide to each side.
function bsceneRock(c, x, y, r, seed) {
  const j = (k) => (bsceneNoise(seed + k) - 0.5) * 0.3, at = (px, py) => [x + px * r, y + py * r];
  const l = at(-1, 0), a = at(-0.75 + j(1), -0.6 + j(2)), t = at(-0.1 + j(3), -1.05 + j(4)), b = at(0.65 + j(5), -0.7 + j(6)), e = at(1, 0), m = at(0.1 + j(7), -0.45);
  const poly = (pts, col) => { c.beginPath(); pts.forEach((p, i) => (i ? c.lineTo(p[0], p[1]) : c.moveTo(p[0], p[1]))); c.closePath(); c.fillStyle = col; c.fill(); };
  baGlow(c, x, y, r * 1.5, r * 0.35, '20,10,18', 0.6);
  poly([l, a, t, b, e, at(0.2, 0.14)], '#4a3540');
  poly([l, a, t, m], '#7a5450'); poly([a, t, m], '#a06a56'); poly([t, b, m], '#5f4248');
}

// A slab of rock the pet stands on: rough edges, a stone top and a glowing rim in the colour of its element.
function bscenePlatform(c, u, p, rx, ry, col, seed) {
  const edge = [];
  for (let i = 0; i < 44; i++) { const t = i / 44 * Math.PI * 2, r = 0.95 + 0.09 * bsceneNoise(seed + i); edge.push([p.x + Math.cos(t) * rx * r, p.y + Math.sin(t) * ry * r]); }
  const trace = (dy) => { c.beginPath(); edge.forEach((q, i) => (i ? c.lineTo(q[0], q[1] + dy) : c.moveTo(q[0], q[1] + dy))); c.closePath(); };
  const rgb = baRgb(col);
  baGlow(c, p.x, p.y + 12 * u, rx * 1.25, ry * 1.6, '16,8,16', 0.7);
  for (let d = 10; d >= 1; d--) { trace(d * u); c.fillStyle = d > 7 ? '#241820' : '#3d2b32'; c.fill(); }
  trace(0); baFillBall(c, '#8a7068', p.x, p.y, rx, ry);
  c.save(); trace(0); c.clip();
  baGlow(c, p.x, p.y, rx * 0.95, ry * 0.95, rgb, 0.5);
  c.restore();
  trace(0); c.lineJoin = 'round';
  c.strokeStyle = 'rgba(' + rgb + ',0.3)'; c.lineWidth = 4 * u; c.stroke();
  c.strokeStyle = col; c.lineWidth = 1.2 * u; c.stroke();
}

function bsceneBuildBackground(v, foeElement) {
  const { W, H, k, u, horizon } = v, bg = document.createElement('canvas'), ground = H - horizon;
  bg.width = Math.round(W * k); bg.height = Math.round(H * k);
  const c = bg.getContext('2d');
  c.scale(k, k);
  const down = (y0, y1, cols) => { const g = c.createLinearGradient(0, y0, 0, y1); cols.forEach((col, i) => g.addColorStop(i / (cols.length - 1), col)); return g; };
  c.fillStyle = down(0, horizon, ['#33204d', '#74365f', '#cf5b48', '#ffb765']); c.fillRect(0, 0, W + 1, horizon + 1);
  const sunX = W * 0.52, sunY = horizon - 34 * u;
  baGlow(c, sunX, sunY, 230 * u, 130 * u, '255,190,100', 0.6);
  c.fillStyle = '#ffe2a0'; c.beginPath(); c.arc(sunX, sunY, 21 * u, 0, Math.PI * 2); c.fill();
  for (let i = 0; i < 9; i++) baGlow(c, W * bsceneNoise(i + 1), horizon * (0.1 + 0.62 * bsceneNoise(i + 21)), (50 + 70 * bsceneNoise(i + 31)) * u, (2.5 + 4 * bsceneNoise(i + 41)) * u, i % 2 ? '255,160,120' : '50,24,66', 0.45); // streaks of cloud
  bsceneMountains(c, v, 74, 92, 3, '#7c4560', '#a85a5e');
  bsceneMountains(c, v, 40, 58, 7, '#4b2d48', '#74404f');
  c.fillStyle = down(horizon, H, ['#a8664f', '#7c4c45', '#432c38']); c.fillRect(0, horizon, W + 1, ground + 1);
  baGlow(c, sunX, horizon, 200 * u, 26 * u, '255,180,100', 0.5);              // the last light on the ground
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (let row = 0; row < 6; row++) { // cracks, wider apart and thicker toward the viewer
    const near = (row + 0.6) / 6, y0 = horizon + ground * near * near, size = (10 + 46 * near) * u;
    for (let x = -size * bsceneNoise(row + 60) * 2, i = 0; x < W; x += size * 3.1, i++) {
      const n = (q) => bsceneNoise(row * 31 + i * 7 + q), pts = [[x, y0]];
      for (let s = 1; s <= 4; s++) pts.push([x + size * (s * 0.55 + n(s) * 0.3), y0 + (n(s + 10) - 0.5) * size * 0.4]);
      const mid = pts[2], branch = [mid, [mid[0] + size * (0.2 + 0.3 * n(20)), mid[1] + size * 0.28]];
      for (const [dy, col] of [[0.9 * u * near, 'rgba(255,190,140,0.22)'], [0, 'rgba(38,20,30,0.75)']]) for (const [line, w] of [[pts, 1], [branch, 0.7]]) {
        c.beginPath(); line.forEach((q, j) => (j ? c.lineTo(q[0], q[1] + dy) : c.moveTo(q[0], q[1] + dy)));
        c.strokeStyle = col; c.lineWidth = (0.5 + 1.6 * near) * w * u; c.stroke();
      }
    }
  }
  for (const [x, y, r, seed] of [[0.03, 0.07, 15, 1], [0.13, 0.03, 8, 2], [0.42, 0.05, 7, 3], [0.55, 0.12, 9, 4], [0.95, 0.06, 13, 5], [0.02, 0.5, 22, 6], [0.6, 0.55, 11, 7], [0.67, 0.6, 6, 8]]) bsceneRock(c, W * x, horizon + ground * y, r * u, seed * 13);
  bscenePlatform(c, u, v.foe, 96 * u, 20 * u, BATTLE_ART_EL[foeElement] || '#9fabb8', 5);
  bscenePlatform(c, u, v.me, 120 * u, 24 * u, BATTLE_ART_EL.fire, 9);         // the dragon's own fire
  const shade = c.createRadialGradient(W / 2, H * 0.45, Math.min(W, H) * 0.5, W / 2, H * 0.45, Math.hypot(W, H) * 0.6); // darker corners
  shade.addColorStop(0, 'rgba(20,8,24,0)'); shade.addColorStop(1, 'rgba(20,8,24,0.5)');
  c.fillStyle = shade; c.fillRect(0, 0, W + 1, H + 1);
  return bg;
}

// Fits the canvas to the scene box; does nothing when the size has not changed.
function bsceneResize() {
  if (!bscene.on) return;
  const box = document.getElementById('battle-scene'), W = box.clientWidth, H = box.clientHeight, o = bscene.view;
  if (W < 1 || H < 1) return;
  const v = bsceneView(W, H, window.devicePixelRatio || 1);
  if (o && o.W === W && o.H === H && o.k === v.k) return;
  bscene.view = v;
  bscene.bg = bsceneBuildBackground(v, bscene.foeElement);
  bscene.cv.width = bscene.bg.width; bscene.cv.height = bscene.bg.height; // clears it, so draw at once
  bsceneDraw();
}

// Draws everything that is on the stage now.
function bsceneDraw() {
  const c = bscene.c, v = bscene.view;
  if (!c || !v) return;
  const { k, u } = v;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalAlpha = 1;
  c.drawImage(bscene.bg, 0, 0);
  for (const i of [1, 0]) { // the opponent first, so the near pet covers its edge
    const p = bscene.pets[i];
    if (!p || p.alpha <= 0) continue;
    const base = i === 0 ? v.me : v.foe, s = base.scale, size = bsceneSpritePx(v, base), sp = battleArtSprite(p.id, p.view, p.pose, size);
    if (!sp) continue;
    const slideX = (1 - bscene.slide) * (i === 0 ? -0.6 : 0.6) * v.W;
    const x = base.x + p.dx * u + slideX, y = base.y + p.dy * u; // the feet
    c.globalAlpha = p.alpha;
    c.setTransform(k, 0, 0, k, 0, 0);
    baGlow(c, x, base.y, 27 * s, 5.5 * s, '20,14,10', 0.5); // contact shadow: it stays on the platform
    if (p.blink && Math.floor(performance.now() / 60) % 2) c.globalAlpha = p.alpha * 0.35;
    c.setTransform(1, 0, 0, 1, 0, 0); // whole canvas pixels, so the bitmap is not blurred
    c.drawImage(sp, Math.round((x - BATTLE_ART_FEET[0] * s) * k), Math.round((y - BATTLE_ART_FEET[1] * s) * k), size, size);
    c.globalAlpha = 1;
    if (p.ring) {
      const r = p.ring, q = r.p;
      c.setTransform(k, 0, 0, k, 0, 0);
      c.strokeStyle = r.col; c.lineWidth = (4 * (1 - q) + 1) * u;
      c.beginPath(); c.ellipse(base.x + p.dx * u, base.y - 20 * s, 40 * s * (0.5 + q * 0.5), 34 * s * (0.5 + q * 0.5), 0, 0, Math.PI * 2); c.stroke();
    }
  }
}

function bsceneFrame(now) {
  bscene.raf = 0;
  if (!bscene.on) return;
  const a = bscene.anim;
  if (a) {
    const k = Math.min(1, (now - a.t0) / a.ms);
    a.step(k);
    bsceneDraw();
    if (k >= 1) { bscene.anim = null; a.done(); } else bscene.raf = requestAnimationFrame(bsceneFrame);
    return;
  }
  bsceneDraw();
}
function bsceneKick() { if (bscene.on && !bscene.raf) bscene.raf = requestAnimationFrame(bsceneFrame); }

function bsceneClearTimers() { for (const t of bscene.timers) clearTimeout(t); bscene.timers = []; }

// Opens the stage for the two pets. Nothing is shown until battleSceneTransitionIn(). me/foe: pet ids.
function battleSceneOpen(meId, foeId) {
  bscene.cv = document.getElementById('battle-canvas');
  bscene.fx = document.getElementById('battle-fx');
  bscene.c = bscene.cv.getContext('2d');
  bscene.pets = [
    { id: meId, view: 'back', pose: 'idle', dx: 0, dy: 0, alpha: 1, blink: false, ring: null },
    { id: foeId, view: 'front', pose: 'idle', dx: 0, dy: 0, alpha: 1, blink: false, ring: null },
  ];
  bscene.foeElement = battlePetById(foeId).elements[0];
  bscene.anim = null; bscene.slide = reduced ? 1 : 0; bscene.on = true; bscene.view = null;
  bsceneResize(); // the overlay is open by now, so the box has its size
  const v = bscene.view;
  if (v) { battleArtPrebake(meId, 'back', bsceneSpritePx(v, v.me)); battleArtPrebake(foeId, 'front', bsceneSpritePx(v, v.foe)); } // every pose now, so nothing is baked while it animates
  if (window.ResizeObserver) { bscene.observer = new ResizeObserver(bsceneResize); bscene.observer.observe(document.getElementById('battle-scene')); }
}

function battleSceneClose() {
  bscene.on = false; bsceneClearTimers();
  if (bscene.observer) { bscene.observer.disconnect(); bscene.observer = null; }
  if (bscene.raf) cancelAnimationFrame(bscene.raf);
  bscene.raf = 0; bscene.anim = null; bscene.pets = [null, null];
  if (bscene.fx) bscene.fx.className = 'battle-fx';
  bscene.c = null; bscene.bg = null; bscene.view = null;
  battleArtClear();
}

// The way in: two flashes, a wipe, then the pets slide in (at most 1.25 s); with reduced motion only a fade (0.3 s). Calls done() when the screen is ready.
function battleSceneTransitionIn(done) {
  const fx = bscene.fx, at = (ms, fn) => bscene.timers.push(setTimeout(fn, ms));
  if (reduced) {
    fx.className = 'battle-fx fx-fade'; bsceneDraw();
    at(BSCENE_FADE_MS, () => { fx.className = 'battle-fx'; done(); });
    return BSCENE_FADE_MS;
  }
  fx.className = 'battle-fx fx-flash';
  at(BSCENE_FLASH_MS, () => { fx.className = 'battle-fx fx-wipe'; });
  at(BSCENE_FLASH_MS + BSCENE_WIPE_MS, () => {
    fx.className = 'battle-fx';
    bscene.anim = { t0: performance.now(), ms: BSCENE_SLIDE_MS, step: (k) => { bscene.slide = 1 - Math.pow(1 - k, 3); }, done: () => { bscene.slide = 1; done(); } };
    bsceneKick();
  });
  return BSCENE_FLASH_MS + BSCENE_WIPE_MS + BSCENE_SLIDE_MS;
}

function battleSceneHoldMs() { return reduced ? 220 : 0; }

// Plays one cue { k, side, dmg } and calls done() when it is over. null plays nothing.
function battleSceneAnim(cue, done) {
  if (!bscene.on || !cue || !bscene.pets[cue.side === undefined ? 0 : cue.side]) { done(); return; }
  const p = bscene.pets[cue.side], ms = BSCENE_ANIM_MS[cue.k] || 300, dir = cue.side === 0 ? 1 : -1;
  if (reduced) { // a pose and a short wait, no motion
    if (cue.k === 'hit') p.pose = 'hit';
    if (cue.k === 'ko') { p.pose = 'ko'; p.alpha = 0.35; }
    if (cue.k === 'attack') p.pose = 'attack';
    bsceneDraw();
    bscene.timers.push(setTimeout(() => { if (cue.k !== 'ko') p.pose = 'idle'; bsceneDraw(); done(); }, 220));
    return;
  }
  const finish = () => { p.dx = 0; p.dy = 0; p.blink = false; p.ring = null; if (cue.k !== 'ko') p.pose = 'idle'; done(); };
  const step = {
    attack: (k) => { p.pose = k < 0.7 ? 'attack' : 'idle'; const s = Math.sin(Math.PI * Math.min(1, k * 1.15)); p.dx = dir * 26 * s; p.dy = -dir * 14 * s; },
    hit: (k) => { p.pose = 'hit'; p.blink = k < 0.85; p.dx = Math.sin(k * 30) * 5 * (1 - k); },
    ko: (k) => { p.pose = 'ko'; p.dy = 40 * k; p.alpha = 1 - k; },
    heal: (k) => { p.ring = { p: k, col: BSCENE_RING.heal }; },
    guard: (k) => { p.ring = { p: k, col: BSCENE_RING.guard }; },
    buff: (k) => { p.ring = { p: k, col: BSCENE_RING.buff }; },
    debuff: (k) => { p.ring = { p: k, col: BSCENE_RING.debuff }; },
    run: (k) => { p.dx = -300 * k; p.alpha = 1 - k * 0.6; },
  }[cue.k];
  if (!step) { done(); return; }
  bscene.anim = { t0: performance.now(), ms, step, done: finish };
  bsceneKick();
}

// Stops whatever is animating (the duel was cancelled): poses back to idle, offsets cleared.
function battleSceneStop() {
  bsceneClearTimers();
  if (bscene.raf) cancelAnimationFrame(bscene.raf);
  bscene.raf = 0; bscene.anim = null; bscene.slide = 1;
  for (const p of bscene.pets) if (p) { p.dx = 0; p.dy = 0; p.blink = false; p.ring = null; if (p.pose !== 'ko') p.pose = 'idle'; }
  if (bscene.fx) bscene.fx.className = 'battle-fx';
  bsceneDraw();
}

// A pose without motion (used when the duel opens and closes).
function battleSceneSetPose(side, pose) { const p = bscene.pets[side]; if (p) { p.pose = pose; bsceneDraw(); } }
function battleSceneShowPet(side, on) { const p = bscene.pets[side]; if (p) { p.alpha = on ? 1 : 0; bsceneDraw(); } }
