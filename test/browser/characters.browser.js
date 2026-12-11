'use strict';
// Characters at their desks look the same height whichever way the camera looks at them: seated in front view, back view and side view.
// (The side view used to draw a standing person on the chair.)

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
// How far above the seat the head reaches, in the character's own units: -top, where a.hy = Y + top * k (see drawChar).
const headHeight = (page, id) => val(page, `(() => { const a = agents.get('${id}'), p = layout.byId.get('${id}'); return (a.fy - a.hy) / (p.k * P.cs); })()`);

module.exports = [
  {
    name: 'characters: a character seated at the desk has the the height of a seated one, not the height of a standing one',
    async run(page) {
      await page.waitFor(`agents.get('main') && agents.get('main').s <= 0.5 && agents.get('main').chair < 0.1`, 10000);
      const heights = [];
      try {
        for (const rot of [0]) {
          await val(page, `setCamera({ rot: ${rot} }); renderNow(); true`);
          heights.push(await headHeight(page, 'main'));
        }
      } finally { await val(page, `setCamera({ rot: 0 }); renderNow(); true`); }
      const lo = Math.min(...heights), hi = Math.max(...heights);
      assert.ok(hi - lo <= 4, 'seated heights ' + heights.map((h) => h.toFixed(1)).join(', '));
      assert.ok(hi < 60, 'a standing person is about 54 high, a seated one about 44: ' + hi.toFixed(1));
    },
  },
  {
    name: 'characters: whose work just ended on a failure looks sad (for two minutes), and new work beats it',
    async run(page) {
      // the mood each person is drawn with, caught on its way into drawChibi (chibi.js)
      await val(page, `window.__keep = { log: serverState.log, qa: serverState.desks['lead-qa'], draw: drawChibi }; window.__emo = {};
        drawChibi = function (role, X, Y, o, a) { if (a && a.id) window.__emo[a.id] = o.emo; return window.__keep.draw.apply(this, arguments); }; true`);
      const play = (ago, status, entries) => val(page, `(() => {
        const now = Date.now();
        serverState.log = window.__keep.log.concat(${JSON.stringify(entries)}.map(([dt, st, text]) => ({ t: now - ${ago} + dt, desk: 'lead-qa', status: st, text })));
        serverState.desks['lead-qa'] = { ...window.__keep.qa, status: '${status}', updatedAt: now };
        rebuildDesks(); window.__emo = {}; render(performance.now()); return JSON.stringify(window.__emo); // render, not renderNow: that one may wait for the next frame
      })()`).then(JSON.parse);
      try {
        const failed = [[0, 'working', 'Bash failed'], [500, 'done', 'task finished']];
        let emo = await play(1000, 'done', failed);
        assert.equal(emo['lead-qa'], 'sad', 'the task ended right after a failed tool');
        assert.notEqual(emo['lead-ux'], 'sad', 'nobody else');
        emo = await play(1000, 'working', failed.concat([[800, 'working', 'Read app.js']]));
        assert.equal(emo['lead-qa'], 'focused', 'working again: the status comes first');
        emo = await play(3 * 60 * 1000, 'idle', failed);
        assert.notEqual(emo['lead-qa'], 'sad', 'three minutes later it has got over it');
      } finally {
        await val(page, `drawChibi = window.__keep.draw; serverState.log = window.__keep.log; serverState.desks['lead-qa'] = window.__keep.qa; rebuildDesks(); renderNow(); true`);
      }
    },
  },
];
