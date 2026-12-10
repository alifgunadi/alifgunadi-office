'use strict';

// ---------- a cache for what never changes between two frames ----------
// Most of the picture is the same in every frame: the floors, the ground and every piece of furniture that does not depend on an agent. This
// file keeps them as bitmaps: one for the floors and the static ground (drawn instead of clearing the canvas) and one small sprite per static
// item (drawn in the depth sort in place of the item). The characters, the pet, the desks (their screen and the chair move with the agent),
// the chairs and the overlays are still drawn every frame. The cache is thrown away whenever anything it was drawn with changes (the layout,
// the camera, the zoom, the pixel ratio, the shading style, the web font) and built again once the picture has been the same for a few frames,
// so a zoom or a turn is never slowed down by it. Needs scene.js (render), layout.js, the globals of core.js.

const CACHE_STABLE_FRAMES = 3;   // frames with an unchanged key before the bitmaps are made
const CACHE_PAD = 28;            // scene units around an item's box for its shadow and outline
const CACHE_MAX_SHARE = 0.3;     // an item that covers more of the canvas than this is drawn directly (a sprite would cost more than it saves)

const renderCache = { key: '', stable: 0, base: null, built: false };

// Everything the cached pictures depend on, as one string. The order of the draw calls inside the frame does not matter.
function renderCacheKey(pw, ph) {
  const fontsReady = !document.fonts || !document.fonts.check || document.fonts.check('800 13px Nunito');
  return [layout.ver, camera.rot, camera.walls, sc, dpr, pw, ph, P.ox, P.oy, P.re, P.rf, TOON_SHADING, SMOOTH_SHADING, fontsReady].join('|');
}

function renderCacheClear() {
  renderCache.base = null; renderCache.built = false;
  if (layout) for (const it of layout.items) it.spr = null;
}

// Called at the start of a frame. Returns true when the bitmaps are ready for this frame.
function renderCacheStep(pw, ph) {
  const key = renderCacheKey(pw, ph);
  if (key !== renderCache.key) { renderCache.key = key; renderCache.stable = 0; renderCacheClear(); return false; }
  if (renderCache.built) return true;
  if (++renderCache.stable < CACHE_STABLE_FRAMES) return false;
  try { renderCacheBuild(pw, ph); } catch (err) { renderCacheClear(); renderCache.stable = -1e9; warnOnce(err); return false; } // never again for this key: draw the long way
  return renderCache.built;
}

function renderCacheCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

// Draws the static things on the (otherwise empty) main canvas and copies them out. The picture is not shown: the frame that follows clears it.
function renderCacheBuild(pw, ph) {
  const s = dpr * sc;
  // an item's box `sb` is projected without the offset of the camera turn (pjr in projection.js: it cancels in the depth sort), so it is added here
  const ox = P.ox + (P.re * P.c - P.rf * P.s) * P.K, oy = P.oy + (P.re * P.s + P.rf * P.c) * P.K * P.tilt;
  const toScene = () => { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, pw, ph); ctx.setTransform(s, 0, 0, s, 0, 0); noShadow(); ctx.globalAlpha = 1; };
  toScene();
  for (const f of layout.floors) safe(f);
  for (const f of layout.ground) if (!f.dyn) safe(f);
  const base = renderCacheCanvas(pw, ph);
  base.getContext('2d').drawImage(canvas, 0, 0);
  for (const it of layout.items) {
    it.spr = null;
    if (it.dyn) continue;
    const pad = CACHE_PAD * s;
    const x0 = Math.max(0, Math.floor((it.sb[0] + ox) * s - pad)), y0 = Math.max(0, Math.floor((it.sb[1] + oy) * s - pad));
    const x1 = Math.min(pw, Math.ceil((it.sb[2] + ox) * s + pad)), y1 = Math.min(ph, Math.ceil((it.sb[3] + oy) * s + pad));
    const w = x1 - x0, h = y1 - y0;
    if (w <= 0 || h <= 0 || w * h > pw * ph * CACHE_MAX_SHARE) continue;
    toScene();
    safe(it.draw);
    const c = renderCacheCanvas(w, h);
    c.getContext('2d').drawImage(canvas, x0, y0, w, h, 0, 0, w, h);
    it.spr = { c, x: x0, y: y0 };
  }
  renderCache.base = base; renderCache.built = true;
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
  const sp = it.spr;
  if (!sp) { safe(it.draw); return; }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(sp.c, sp.x, sp.y);
  ctx.setTransform(dpr * sc, 0, 0, dpr * sc, 0, 0);
}
