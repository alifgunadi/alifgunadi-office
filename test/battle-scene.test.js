'use strict';
// Where the duel scene puts the pets for a size of the scene box (bsceneView in public/js/battle-scene.js).

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run } = loadBattle(['battle-scene.js']);
const view = (w, h, ratio = 1) => run(`bsceneView(${w}, ${h}, ${ratio})`);
// A pet is 80 units wide with its feet 74 units below the top of its box.
const box = (p) => ({ x0: p.x - 40 * p.scale, x1: p.x + 40 * p.scale, y0: p.y - 74 * p.scale, y1: p.y });

describe('duel scene layout', () => {
  for (const [w, h] of [[1920, 960], [1440, 780], [3440, 1300], [844, 270], [768, 900], [390, 570], [390, 380], [375, 247]]) {
    it('keeps both pets inside a scene of ' + w + ' x ' + h, () => {
      const v = view(w, h);
      for (const p of [v.me, v.foe]) {
        const b = box(p);
        assert.ok(b.x0 >= -1 && b.x1 <= w + 1 && b.y0 >= -1 && b.y1 <= h, JSON.stringify(b));
      }
      assert.ok(v.horizon > 0 && v.horizon < v.foe.y && v.foe.y < v.me.y);
    });
  }

  it('leaves room for the HP panel under the pet on an upright phone', () => {
    const v = view(390, 570);
    assert.ok(570 - (v.me.y + 24 * v.u) >= 100);
  });

  it('draws at the pixel ratio of the screen, up to 2 and up to the pixels of a 4K screen', () => {
    assert.equal(view(1440, 780, 1).k, 1);
    assert.equal(view(1440, 780, 1.5).k, 1.5);
    assert.equal(view(390, 570, 3).k, 2);
    const v = view(3840, 1900, 2);
    assert.ok(v.W * v.H * v.k * v.k <= 3840 * 2160 + 1);
  });
});
