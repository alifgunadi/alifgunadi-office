'use strict';
// Keeping characters apart (public/js/separation-logic.js), run in a vm without a browser.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'separation-logic.js'), 'utf8'), ctx, { filename: 'separation-logic.js' });
const sep = (b, free) => vm.runInContext('separateBodies', ctx)(b, free);
const R = vm.runInContext('SEP_R', ctx);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

describe('separateBodies', () => {
  it('moves a walker out of the way of somebody who stands still, and never the one who stands', () => {
    const out = sep([{ x: 100, y: 100, hx: 1, hy: 0, move: true }, { x: 105, y: 100, hx: 0, hy: 0, move: false }]);
    assert.equal(out[1].x, 105);
    assert.equal(out[1].y, 100);
    // the push leans sideways (SEP_BIAS), so the gap ends a little under R; it must still be clearly apart
    assert.ok(dist(out[0], out[1]) >= R * 0.9, `distance ${dist(out[0], out[1])}`);
  });
  it('lets two walkers that meet head on pass on opposite sides, also at distance 0', () => {
    const out = sep([{ x: 100, y: 100, hx: 1, hy: 0, move: true }, { x: 100, y: 100, hx: -1, hy: 0, move: true }]);
    assert.ok(dist(out[0], out[1]) >= R - 1);
    assert.ok((out[0].y - 100) * (out[1].y - 100) < 0, 'opposite sides');
  });
  it('leaves bodies that are far apart or all standing', () => {
    const out = sep([{ x: 200, y: 0, hx: 0, hy: 0, move: true }, { x: 5, y: 5, move: false }, { x: 6, y: 5, move: false }]);
    assert.deepEqual(out.map((o) => [o.x, o.y]), [[200, 0], [5, 5], [6, 5]]);
  });
  it('never steps onto a blocked place', () => {
    const free = (x, y) => y >= 100; // a wall above
    const out = sep([{ x: 100, y: 101, hx: 1, hy: 0, move: true }, { x: 100, y: 112, hx: 0, hy: 0, move: false }], free);
    assert.ok(free(out[0].x, out[0].y));
  });
  it('copes with no heading and bodies on the same spot', () => {
    const out = sep([{ x: 1, y: 1, move: true }, { x: 1, y: 1, move: false }]);
    assert.ok(Number.isFinite(out[0].x) && Number.isFinite(out[0].y) && dist(out[0], out[1]) > 5);
  });
});
