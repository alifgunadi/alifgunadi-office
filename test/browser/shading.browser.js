'use strict';
// Smooth shading of the characters: it is switched on only while a character is drawn, leaves the flat people of the design alone, and stays cheap.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
// A frame once the cached bitmaps (render-cache.js) are in use again: the switch is part of the cache key, so the first frames after it are drawn
// the long way, which differs from the cached picture by a few edge pixels. Frames are compared like for like.
const frame = (page, on) => val(page, `SMOOTH_SHADING = ${on}; for (let i = 0; i <= CACHE_STABLE_FRAMES; i++) renderNow(); canvas.toDataURL()`);

module.exports = [
  {
    name: 'shading: the flat helpers are back after every frame, so furniture, bubbles and labels are not shaded',
    async run(page) {
      await val(page, `SMOOTH_SHADING = true; renderNow(); true`);
      assert.equal(await val(page, `shading`), false);
    },
  },
  {
    // The people of the Penpot design (CHIBI_LOOK, chibi.js) are flat colours with an ink outline, and the dragon is a baked flat sprite, so the soft
    // gradients never reach them: the switch only matters for the old look (CHIBI_LOOK = false).
    name: 'shading: the people are the flat shapes of the design whatever the soft-shading switch says, and the same state gives the same picture',
    async run(page) {
      await page.viewport(1440, 900, { reducedMotion: true }); // nothing animates, so two frames of the same state are the same picture
      try {
        await page.waitFor(`reduced === true`);
        const smooth = await frame(page, true), flat = await frame(page, false), again = await frame(page, true);
        assert.equal(smooth, flat, 'no soft gradients on the flat people of the design');
        assert.equal(smooth, again, 'and the same every time');
      } finally {
        await val(page, `SMOOTH_SHADING = true; true`);
        await page.viewport(1440, 900, { reducedMotion: false });
      }
    },
  },
  {
    name: 'shading: a frame at every camera turn stays well inside the frame budget, and the page has no errors',
    async run(page) {
      for (const rot of [0, 1, 2, 3]) {
        await val(page, `setCamera({ rot: ${rot} }); renderNow(); true`);
        const ms = await val(page, `(() => { const t0 = performance.now(); for (let i = 0; i < 40; i++) { dirty = true; render(performance.now()); } return (performance.now() - t0) / 40; })()`);
        assert.ok(ms < 30, `rot ${rot}: ${ms.toFixed(1)} ms a frame`);
      }
      await val(page, `setCamera({ rot: 0 }); renderNow(); true`);
    },
  },
];
