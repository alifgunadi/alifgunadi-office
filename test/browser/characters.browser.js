'use strict';
// Characters at their desks look the same height whichever way the camera looks at them: seated in front view, back view and side view.
// (The side view used to draw a standing person on the chair.)

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
// How far above the seat the head reaches, in the character's own units: -top, where a.hy = Y + top * k (see drawChar).
const headHeight = (page, id) => val(page, `(() => { const a = agents.get('${id}'), p = layout.byId.get('${id}'); return (a.fy - a.hy) / (p.k * P.cs); })()`);

module.exports = [
  {
    name: 'characters: a character seated at the desk has the same height at every camera turn (side views included), not the height of a standing one',
    async run(page) {
      await page.waitFor(`agents.get('main') && agents.get('main').s <= 0.5 && agents.get('main').chair < 0.1`, 10000);
      const heights = [];
      try {
        for (const rot of [0, 1, 2, 3]) {
          await val(page, `setCamera({ rot: ${rot} }); renderNow(); true`);
          heights.push(await headHeight(page, 'main'));
        }
      } finally { await val(page, `setCamera({ rot: 0 }); renderNow(); true`); }
      const lo = Math.min(...heights), hi = Math.max(...heights);
      assert.ok(hi - lo <= 4, 'seated heights ' + heights.map((h) => h.toFixed(1)).join(', '));
      assert.ok(hi < 50, 'a standing person is about 54 high, a seated one about 44: ' + hi.toFixed(1));
    },
  },
];
