'use strict';
// The right-click menu of the stage: who a bulk order reaches, why an item is off, the summary line and where the menu sits
// (public/js/stage-menu-logic.js on top of orders-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, Array });
for (const f of ['orders-logic.js', 'stage-menu-logic.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8'), ctx, { filename: f });
// Results go through JSON so deepEqual does not trip over the vm's own Array/Object prototypes.
const call = (fn, ...args) => JSON.parse(vm.runInContext(`JSON.stringify(${fn}(${args.map((a) => JSON.stringify(a)).join(', ')}))`, ctx));
const c = (id, status, ordered, placeholder) => ({ id, status, ordered: !!ordered, placeholder: !!placeholder });

describe('stageMenuPlan', () => {
  const cands = [c('a', 'idle'), c('b', 'working'), c('c', 'waiting'), c('d', 'done'), c('e', 'idle', true), c('guest:tamu', 'idle', false, true)];
  it('sends everybody who is not working or waiting, and counts the busy ones', () => {
    for (const order of ['lounge', 'ceo']) {
      const p = call('stageMenuPlan', order, cands);
      assert.deepEqual(p.send, ['a', 'd', 'e']);
      assert.equal(p.busy, 2);
      assert.equal(p.total, 5); // the "Tamu" stand-in is not a character
    }
  });
  it('sends back only those who are away, whatever their desk does', () => {
    const p = call('stageMenuPlan', 'back', [c('a', 'idle', true), c('b', 'working', true), c('d', 'idle', false)]);
    assert.deepEqual(p.send, ['a', 'b']);
    assert.equal(p.busy, 0);
  });
  it('survives odd input', () => {
    assert.deepEqual(call('stageMenuPlan', 'lounge', null), { send: [], busy: 0, total: 0 });
    assert.deepEqual(call('stageMenuPlan', 'lounge', [null, {}, { id: 3 }]).send, []);
    assert.deepEqual(call('stageMenuPlan', 'nope', [c('a', 'idle')]).send, []);
  });
});

describe('stageMenuDisabled', () => {
  it('is off, with a reason, when the item would do nothing', () => {
    assert.equal(call('stageMenuDisabled', 'all-lounge', [], true), 'No employees yet');
    assert.equal(call('stageMenuDisabled', 'all-lounge', [c('b', 'working'), c('c', 'waiting')], true), 'Everyone is busy');
    assert.equal(call('stageMenuDisabled', 'all-ceo', [c('guest:tamu', 'idle', false, true)], true), 'No employees yet');
    assert.equal(call('stageMenuDisabled', 'all-back', [c('a', 'idle')], true), 'Nobody has been sent');
    assert.equal(call('stageMenuDisabled', 'main-ceo', [], false), 'No CEO room');
  });
  it('is on when somebody can be reached', () => {
    assert.equal(call('stageMenuDisabled', 'all-lounge', [c('a', 'idle'), c('b', 'working')], true), '');
    assert.equal(call('stageMenuDisabled', 'all-ceo', [c('a', 'done')], true), '');
    assert.equal(call('stageMenuDisabled', 'all-back', [c('a', 'working', true)], true), '');
    assert.equal(call('stageMenuDisabled', 'main-ceo', [], true), '');
  });
  it('gives every item of the menu a known order', () => {
    const items = JSON.parse(vm.runInContext('JSON.stringify(STAGE_MENU_ITEMS)', ctx));
    assert.deepEqual(items.map((i) => i.id), ['all-lounge', 'all-ceo', 'all-back', 'main-ceo', 'main-pantry']);
    for (const i of items) assert.ok(!i.order || vm.runInContext(`orderById(${JSON.stringify(i.order)})`, ctx), i.id);
    assert.equal(call('stageMenuDisabled', 'zzz', [], true), 'Unknown');
  });
});

describe('stageMenuSummary', () => {
  it('says how many went and how many keep working', () => {
    assert.equal(call('stageMenuSummary', 'lounge', { sent: 8, busy: 2, failed: 0 }), '8 employees sent to the pantry, 2 busy working');
    assert.equal(call('stageMenuSummary', 'ceo', { sent: 3, busy: 0, failed: 1 }), '3 employees sent to the CEO room, 1 found no way');
    assert.equal(call('stageMenuSummary', 'back', { sent: 4 }), '4 employees back to their desks');
  });
  it('says so when nobody could be reached, and ignores garbage numbers', () => {
    assert.match(call('stageMenuSummary', 'lounge', { sent: 0, busy: 5, failed: 0 }), /Nobody.*5 busy working/);
    assert.match(call('stageMenuSummary', 'back', { sent: 0 }), /Nobody/);
    assert.equal(call('stageMenuSummary', 'lounge', { sent: -3, busy: 'x', failed: null }), 'Nobody could be called to the pantry');
    assert.doesNotThrow(() => call('stageMenuSummary', 'lounge', null));
  });
});

describe('stageMenuStagger', () => {
  it('spreads the answers, caps the delay and has none with reduced motion', () => {
    assert.equal(call('stageMenuStagger', 0, false), 0);
    assert.equal(call('stageMenuStagger', 2, false), 280);
    assert.equal(call('stageMenuStagger', 99, false), 8 * 140);
    assert.equal(call('stageMenuStagger', 5, true), 0);
  });
});

describe('stageMenuPosition', () => {
  const pos = (o) => call('stageMenuPosition', Object.assign({ w: 300, h: 200, bw: 1000, bh: 700, inset: 16 }, o));
  it('opens at the pointer when there is room', () => {
    assert.deepEqual(pos({ x: 100, y: 120 }), { x: 100, y: 120 });
  });
  it('opens to the other side of the pointer near the right and bottom edges', () => {
    assert.deepEqual(pos({ x: 900, y: 600 }), { x: 600, y: 400 });
  });
  it('keeps the menu inside the edges (inset) even for a pointer at the very corner', () => {
    assert.deepEqual(pos({ x: 0, y: 0 }), { x: 16, y: 16 });
    assert.deepEqual(pos({ x: 1000, y: 700 }), { x: 684, y: 484 });
  });
  it('pins it to the inset when the area is smaller than the menu, and never gives NaN', () => {
    assert.deepEqual(pos({ x: 50, y: 50, bw: 200, bh: 100 }), { x: 16, y: 16 });
    const p = pos({ x: NaN, y: undefined });
    assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y));
  });
});
