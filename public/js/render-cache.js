'use strict';

// ---------- a cache for what does not change between two frames ----------
// Most of the picture is the same in every frame: the floors, the ground and the furniture. This file keeps them as bitmaps: one for the floors
// and the static ground (drawn instead of clearing the canvas) and one small sprite per item (drawn in the depth sort in place of the item).
// An item whose look depends on the state of an agent (a desk: whether its owner is at it and the status) has a `state()` in layout.js and one
// sprite per state it has been seen in, built the first time it is needed. Items that move with an agent (a chair, `dyn`), the characters, the
// pet and the overlays are drawn every frame. The bitmaps are drawn by swapping the global `ctx` (core.js) for the context of the bitmap.
// The cache is thrown away whenever anything it was drawn with changes (the layout, the camera, the zoom, the pixel ratio, the shading style,
// the web font) and used again once the picture has been the same for a few frames, so a zoom or a turn is never slowed down by it.
// Needs scene.js (render, warnOnce), layout.js, the globals of core.js.

const CACHE_STABLE_FRAMES = 3;   // frames with an unchanged key before the bitmaps are used
const CACHE_PAD = 28;            // scene units around an item's box for its shadow and outline
const CACHE_MAX_SHARE = 0.3;     // an item that covers more of the canvas than this is drawn directly (a sprite would cost more than it saves)
const CACHE_MAX_STATES = 12;     // sprites kept per item (a desk has at most 8 states: at the desk or not, four statuses)

const renderCache = { key: '', stable: 0, base: null, built: false };

// Everything the cached pictures depend on, as one string.
function renderCacheKey(pw, ph) {
  const fontsReady = !document.fonts || !document.fonts.check || document.fonts.check('800 13px Nunito');
  return [layout.ver, camera.rot, camera.walls, sc, dpr, pw, ph, P.ox, P.oy, P.re, P.rf, TOON_SHADING, SMOOTH_SHADING, fontsReady].join('|');
}

function renderCacheClear() {
  renderCache.base = null; renderCache.built = false;
  if (layout) for (const it of layout.items) it.sprs = null;
}

// Called at the start of a frame. Returns true when the bitmaps may be used for this frame.
function renderCacheStep(pw, ph) {
  const key = renderCacheKey(pw, ph);
  if (key !== renderCache.key) { renderCache.key = key; renderCache.stable = 0; renderCacheClear(); return false; }
  if (renderCache.built) return true;
  if (++renderCache.stable < CACHE_STABLE_FRAMES) return false;
  try { renderCacheBuild(pw, ph); } catch (err) { renderCacheClear(); renderCache.stable = -1e9; warnOnce(err); return false; } // never again for this key: draw the long way
  return renderCache.built;
}

// Runs `draw` with the global ctx pointing into canvas `c`, whose top left corner is the device pixel (x0, y0) of the frame.
function renderCacheDraw(c, x0, y0, draw) {
  const g = c.getContext('2d'), prev = ctx, s = dpr * sc;
  ctx = g;
  try { g.setTransform(s, 0, 0, s, -x0, -y0); noShadow(); g.globalAlpha = 1; draw(); } finally { ctx = prev; }
}

function renderCacheCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function renderCacheBuild(pw, ph) {
  const base = renderCacheCanvas(pw, ph);
  renderCacheDraw(base, 0, 0, () => {
    for (const f of layout.floors) safe(f);
    for (const f of layout.ground) if (!f.dyn) safe(f);
  });
  renderCache.base = base; renderCache.built = true;
}

// The sprite of an item in its current state, built on first use: { c, x, y } (x, y: its place in device pixels), or null when it is drawn directly.
function itemSprite(it) {
  let key = '';
  if (it.dyn || !it.wr) return null; // the characters and the pet are items of the depth sort too, but they are new objects every frame (only the layout's items have `wr`)
  if (it.state) { try { key = it.state(); } catch (err) { return null; } }
  let m = it.sprs;
  if (!m) m = it.sprs = new Map();
  if (m.has(key)) return m.get(key);
  const pw = canvas.width, ph = canvas.height, s = dpr * sc, pad = CACHE_PAD * s;
  // an item's box `sb` is projected without the offset of the camera turn (pjr in projection.js: it cancels in the depth sort), so it is added here
  const ox = P.ox + (P.re * P.c - P.rf * P.s) * P.K, oy = P.oy + (P.re * P.s + P.rf * P.c) * P.K * P.tilt;
  const x0 = Math.max(0, Math.floor((it.sb[0] + ox) * s - pad)), y0 = Math.max(0, Math.floor((it.sb[1] + oy) * s - pad));
  const x1 = Math.min(pw, Math.ceil((it.sb[2] + ox) * s + pad)), y1 = Math.min(ph, Math.ceil((it.sb[3] + oy) * s + pad));
  const w = x1 - x0, h = y1 - y0;
  let sp = null;
  if (w > 0 && h > 0 && w * h <= pw * ph * CACHE_MAX_SHARE && m.size < CACHE_MAX_STATES) {
    const c = renderCacheCanvas(w, h);
    renderCacheDraw(c, x0, y0, () => safe(it.draw));
    sp = { c, x: x0, y: y0 };
  }
  m.set(key, sp);
  return sp;
}

// The empty canvas of a frame with the floors and the ground on it. `cached`: the result of renderCacheStep.
function drawStaticBase(cached, pw, ph) {
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, pw, ph);
  if (cached && renderCache.base) {
    ctx.drawImage(renderCache.base, 0, 0);
    ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
    noShadow();
    ctx.globalAlpha = 1;
    for (const f of layout.ground) if (f.dyn) safe(f);
    return;
  }
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
  noShadow();
  ctx.globalAlpha = 1;
  for (const f of layout.floors) safe(f);
  for (const f of layout.ground) safe(f);
}

// One item of the depth sort: its sprite when it has one, else drawn directly.
function drawSortedItem(it) {
  const sp = renderCache.built ? itemSprite(it) : null;
  if (!sp) { safe(it.draw); return; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(sp.c, sp.x, sp.y);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
}
