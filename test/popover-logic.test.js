'use strict';
// Where the pop-up above a character goes (public/js/popover-logic.js), run in a vm without a browser.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'popover-logic.js'), 'utf8'), ctx, { filename: 'popover-logic.js' });
const place = (o) => { ctx.input = o; return vm.runInContext('placePopover(input)', ctx); }; // the object itself, so NaN and Infinity reach the function

const base = { anchor: { x: 500, y: 300, y2: 380 }, size: { w: 272, h: 150 }, bounds: { w: 1000, h: 700 }, inset: 16, gap: 12, tail: 24 };
const mix = (o) => ({ ...base, ...o });

describe('placePopover', () => {
  it('sits above the head, centred on it, with the tail in the middle', () => {
    const p = place(base);
    assert.equal(p.side, 'above');
    assert.equal(p.x, 500 - 136);
    assert.equal(p.y, 300 - 12 - 150);
    assert.equal(p.tailX, 136);
  });

  it('flips below the character when there is no room above (a back-row desk)', () => {
    const p = place(mix({ anchor: { x: 500, y: 100, y2: 180 } }));
    assert.equal(p.side, 'below');
    assert.equal(p.y, 180 + 12);
  });

  it('flips below from the top of the box when y2 is missing', () => {
    const p = place(mix({ anchor: { x: 500, y: 100 } }));
    assert.equal(p.side, 'below');
    assert.equal(p.y, 100 + 12);
  });

  it('stays above when it fits exactly and flips one pixel earlier', () => {
    assert.equal(place(mix({ anchor: { x: 500, y: 150 + 12 + 16, y2: 400 } })).side, 'above');
    assert.equal(place(mix({ anchor: { x: 500, y: 150 + 12 + 16 - 1, y2: 400 } })).side, 'below');
  });

  it('takes the side with more room, clamped inside the bounds, when neither fits', () => {
    const tall = mix({ size: { w: 272, h: 600 }, anchor: { x: 500, y: 250, y2: 330 } });
    const p = place(tall);
    assert.equal(p.side, 'below'); // 700 - 16 - 342 = 342 below against 222 above
    assert.equal(p.y, 700 - 16 - 600);
    const q = place(mix({ size: { w: 272, h: 600 }, anchor: { x: 500, y: 450, y2: 530 } }));
    assert.equal(q.side, 'above');
    assert.equal(q.y, 16);
  });

  it('clamps at the left edge and keeps the tail on the head', () => {
    const p = place(mix({ anchor: { x: 40, y: 300, y2: 380 } }));
    assert.equal(p.x, 16);
    assert.equal(p.tailX, 24); // the head is 24px from the left edge of the pop-up: exactly the clearance
  });

  it('clamps at the right edge and keeps the tail on the head', () => {
    const p = place(mix({ anchor: { x: 900, y: 300, y2: 380 } }));
    assert.equal(p.x, 1000 - 16 - 272);
    assert.equal(p.tailX, 900 - p.x);
  });

  it('keeps the tail away from the rounded corners when the head is outside the pop-up', () => {
    const left = place(mix({ anchor: { x: -50, y: 300, y2: 380 } }));
    assert.equal(left.x, 16);
    assert.equal(left.tailX, 24);
    const right = place(mix({ anchor: { x: 5000, y: 300, y2: 380 } }));
    assert.equal(right.tailX, 272 - 24);
  });

  it('narrow bounds: the pop-up starts at the inset and the tail is still inside it', () => {
    const p = place(mix({ bounds: { w: 200, h: 700 }, anchor: { x: 150, y: 300, y2: 380 } }));
    assert.equal(p.x, 16);
    assert.ok(p.tailX >= 24 && p.tailX <= 272 - 24);
  });

  it('a pop-up narrower than two tail clearances puts the tail in the middle', () => {
    const p = place(mix({ size: { w: 30, h: 40 } }));
    assert.equal(p.tailX, 15);
  });

  it('zero, missing and garbage input never throws or returns NaN', () => {
    for (const o of [undefined, null, {}, { anchor: null }, { anchor: { x: NaN, y: Infinity }, size: { w: 'a', h: -5 }, bounds: { w: undefined, h: -1 }, inset: NaN, gap: -3, tail: 'x' }, mix({ size: { w: 0, h: 0 } })]) {
      const p = place(o);
      assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y) && Number.isFinite(p.tailX), String(o));
      assert.ok(p.side === 'above' || p.side === 'below');
    }
  });
});
