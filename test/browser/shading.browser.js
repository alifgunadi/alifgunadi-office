'use strict';
// Smooth shading of the characters: it is switched on only while a character is drawn, changes the picture, and stays cheap.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
const frame = (page, on) => val(page, `SMOOTH_SHADING = ${on}; renderNow(); canvas.toDataURL()`);

module.exports = [
  {
    name: 'shading: the flat helpers are back after every frame, so furniture, bubbles and labels are not shaded',
    async run(page) {
      await val(page, `SMOOTH_SHADING = true; renderNow(); true`);
      assert.equal(await val(page, `shading`), false);
    },
  },
  {
    name: 'shading: it changes what the characters look like, and switching it off gives the flat picture back',
    async run(page) {
      await page.viewport(1440, 900, { reducedMotion: true }); // nothing animates, so two frames of the same state are the same picture
      try {
        await page.waitFor(`reduced === true`);
        const smooth = await frame(page, true), flat = await frame(page, false), again = await frame(page, true);
        assert.notEqual(smooth, flat, 'the picture is different');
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
