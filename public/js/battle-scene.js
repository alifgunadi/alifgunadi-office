'use strict';

// ---------- duel scene: the transition into the duel screen and the canvas with two big pets (PET art: battle-art.js) ----------
// The opponent stands on the top right platform seen from the front, the player's pet on the bottom left seen from behind. The canvas is 480 x 320 logical pixels,
// scaled by CSS without smoothing. The scene draws only while something moves (slide-in, an attack, a hit, a KO); between two turns nothing runs. With reduced
// motion nothing slides, lunges or shakes: a pose changes and a fade replaces the wipe. Needs battle-art.js, core.js (`reduced`).

const BSCENE_W = 480, BSCENE_H = 320;
const BSCENE_ME = { x: 150, y: 302, scale: 3 }, BSCENE_FOE = { x: 352, y: 172, scale: 2 };
const BSCENE_FLASH_MS = 300, BSCENE_WIPE_MS = 450, BSCENE_SLIDE_MS = 450, BSCENE_FADE_MS = 300;
const BSCENE_ANIM_MS = { attack: 360, hit: 420, ko: 650, heal: 420, guard: 380, buff: 380, debuff: 380, run: 420 };
const BSCENE_RING = { heal: '#4ade80', guard: '#93c5fd', buff: '#fcd34d', debuff: '#fca5a5' };

const bscene = { cv: null, c: null, fx: null, on: false, raf: 0, pets: [null, null], anim: null, slide: 1, bg: null, timers: [], el: [null, null] };

function bsceneBuildBackground(foeElement) {
  const bg = document.createElement('canvas');
  bg.width = BSCENE_W; bg.height = BSCENE_H;
  const c = bg.getContext('2d');
  const sky = ['#9ad0f0', '#b8e0f4', '#d6eefa'];
  sky.forEach((col, i) => { c.fillStyle = col; c.fillRect(0, i * 60, BSCENE_W, 60); });
  c.fillStyle = '#8bc78b'; c.fillRect(0, 170, BSCENE_W, 150);
  c.fillStyle = '#74b374'; c.fillRect(0, 230, BSCENE_W, 90);
  c.fillStyle = '#5f9f5f'; c.fillRect(0, 280, BSCENE_W, 40);
  c.fillStyle = '#a8d8a8'; for (let x = 0; x < BSCENE_W; x += 40) c.fillRect(x + ((x / 40) % 2) * 12, 150, 28, 20); // far hedge
  const col = (BATTLE_ART_EL[foeElement] || '#9fabb8');
  for (const [p, rx, ry] of [[BSCENE_FOE, 96, 20], [BSCENE_ME, 120, 24]]) { // platforms: a dark rim, a stone top, a tint of the foe's element on its own
    c.fillStyle = '#4a3c30'; c.beginPath(); c.ellipse(p.x, p.y + 8, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = p === BSCENE_FOE ? col : '#c9b99a'; c.beginPath(); c.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.25)'; c.beginPath(); c.ellipse(p.x - 8, p.y - 4, rx * 0.7, ry * 0.6, 0, 0, Math.PI * 2); c.fill();
  }
  return bg;
}

function bscenePet(i) { return bscene.pets[i]; }

// Draws everything that is on the stage now.
function bsceneDraw() {
  const c = bscene.c;
  if (!c) return;
  c.imageSmoothingEnabled = false;
  c.drawImage(bscene.bg, 0, 0);
  for (const i of [1, 0]) { // the opponent first, so the near pet covers its edge
    const p = bscene.pets[i];
    if (!p || p.alpha <= 0) continue;
    const base = i === 0 ? BSCENE_ME : BSCENE_FOE, sp = battleArtSprite(p.id, p.view, p.pose);
    if (!sp) continue;
    const s = base.scale, slideX = (1 - bscene.slide) * (i === 0 ? -260 : 260);
    const x = base.x + p.dx + slideX - BATTLE_ART_FEET[0] * s, y = base.y + p.dy - BATTLE_ART_FEET[1] * s;
    c.globalAlpha = p.alpha;
    if (p.blink && Math.floor(performance.now() / 60) % 2) c.globalAlpha = p.alpha * 0.35;
    c.drawImage(sp, x, y, BATTLE_ART_SIZE * s, BATTLE_ART_SIZE * s);
    c.globalAlpha = 1;
    if (p.ring) {
      const r = p.ring, k = r.p;
      c.strokeStyle = r.col; c.lineWidth = 4 * (1 - k) + 1;
      c.beginPath(); c.ellipse(base.x + p.dx, base.y - 40 * s / 2, 40 * s * (0.5 + k * 0.5), 34 * s * (0.5 + k * 0.5), 0, 0, Math.PI * 2); c.stroke();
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
  bscene.bg = bsceneBuildBackground(battlePetById(foeId).elements[0]);
  bscene.anim = null; bscene.slide = reduced ? 1 : 0; bscene.on = true;
  battleArtPrebake([meId, foeId], 'front'); // every pose now, so nothing is baked while it animates
  bsceneDraw();
}

function battleSceneClose() {
  bscene.on = false; bsceneClearTimers();
  if (bscene.raf) cancelAnimationFrame(bscene.raf);
  bscene.raf = 0; bscene.anim = null; bscene.pets = [null, null];
  if (bscene.fx) bscene.fx.className = 'battle-fx';
  bscene.c = null; bscene.bg = null;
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
    hit: (k) => { p.pose = 'hit'; p.blink = k < 0.85; p.dx = Math.round(Math.sin(k * 30) * 5 * (1 - k)); },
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
