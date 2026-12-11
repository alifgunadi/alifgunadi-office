'use strict';
// Orders to the characters: who can be sent where, what they answer, and the places they are sent to (public/js/orders-logic.js on top of nav.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, Float32Array, Int32Array, Uint8Array, Infinity, Set });
for (const f of ['nav.js', 'orders-logic.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8'), ctx, { filename: f });
const run = (code) => vm.runInContext(code, ctx);
const grid = (obstacles, w = 600, h = 400) => { ctx.__obs = obstacles; return run(`buildNavGrid({ w: ${w}, h: ${h} }, __obs)`); };
const spots = (g, center, rect, taken, from) => { Object.assign(ctx, { __g: g, __c: center, __r: rect, __t: taken, __f: from }); return run('orderSpots(__g, __c, __r, __t, __f)'); };
const follow = (g, owner, from, taken) => { Object.assign(ctx, { __g: g, __o: owner, __f: from, __t: taken }); return run('followSpots(__g, __o, __f, __t)'); };
const blocked = (o, s, ordered) => run(`orderBlocked(${JSON.stringify(o)}, ${JSON.stringify(s)}, ${ordered})`);

describe('orderBlocked', () => {
  it('sends only characters without real work', () => {
    for (const o of ['lounge', 'ceo', 'follow']) {
      assert.equal(blocked(o, 'idle', false), '');
      assert.equal(blocked(o, 'done', false), '');
      assert.equal(blocked(o, undefined, false), '');
      assert.notEqual(blocked(o, 'working', false), '');
      assert.notEqual(blocked(o, 'waiting', false), '');
    }
  });
  it('lets only somebody who is away on an order be sent back', () => {
    assert.notEqual(blocked('back', 'idle', false), '');
    assert.equal(blocked('back', 'idle', true), '');
    assert.equal(blocked('back', 'working', true), '', 'work does not stop the way back');
  });
  it('refuses an order that does not exist', () => {
    assert.notEqual(blocked('dance', 'idle', false), '');
  });
});

describe('orderReply', () => {
  it('answers every order with a line that fits a bubble, and nothing for an unknown one', () => {
    for (const o of run('ORDERS.map((x) => x.id)')) for (const n of [0, 1, 2, 3, 9, -4, NaN]) {
      const t = run(`orderReply(${JSON.stringify(o)}, ${n})`);
      assert.ok(t.length > 0 && t.length <= 32, `${o} / ${n}: "${t}"`);
    }
    assert.equal(run("orderReply('dance', 0)"), '');
  });
});

describe('orderSpots', () => {
  const rect = [100, 100, 400, 300];
  it('lists free places inside the room, the ones near the character first', () => {
    const g = grid([]);
    const list = spots(g, [250, 200], rect, [], { x: 120, y: 200 });
    assert.ok(list.length > 4);
    for (const [x, y] of list) {
      assert.ok(x >= rect[0] && x <= rect[2] && y >= rect[1] && y <= rect[3], 'inside the room');
      ctx.__g = g;
      assert.equal(run(`navFree(__g, ${x}, ${y})`), true);
    }
    assert.ok(list[0][0] < 250, 'the character comes from the left, so does the first place');
  });
  it('leaves out furniture and places that another character is going to', () => {
    const g = grid([{ x0: 270, y0: 100, x1: 400, y1: 300 }]);
    const list = spots(g, [250, 200], rect, [[210, 200]], { x: 300, y: 200 });
    for (const [x, y] of list) {
      assert.ok(x < 270, 'nothing inside the furniture');
      assert.ok(Math.hypot(x - 210, y - 200) >= run('ORDER_SPOT_GAP'), 'nobody on the same spot');
    }
  });
  it('gives nothing when the room has no free place', () => {
    // the array comes out of a vm context, so compare the length (deepEqual checks the prototype too)
    assert.equal(spots(grid([{ x0: 0, y0: 0, x1: 600, y1: 400 }]), [250, 200], rect, [], { x: 0, y: 0 }).length, 0);
  });
});

describe('followSpots', () => {
  it('lists free places around him, none closer than the gap and none taken', () => {
    const g = grid([]);
    const owner = { x: 300, y: 200 }, gap = run('FOLLOW_GAP');
    const list = follow(g, owner, { x: 100, y: 200 }, [[300 - gap, 200]]);
    assert.ok(list.length > 5);
    for (const [x, y] of list) {
      assert.ok(Math.hypot(x - owner.x, y - owner.y) >= gap - 0.001);
      assert.ok(Math.hypot(x - (300 - gap), y - 200) >= run('ORDER_SPOT_GAP'));
    }
    assert.ok(list[0][0] < owner.x, 'he is to its right, so the first place is on his left');
  });
  it('walks only when far enough from him', () => {
    const gap = run('FOLLOW_GAP + FOLLOW_SLACK');
    const need = (d) => { ctx.__a = { x: 0, y: 0 }; ctx.__b = { x: d, y: 0 }; return run('followNeedsWalk(__a, __b)'); };
    assert.equal(need(gap - 1), false);
    assert.equal(need(gap + 1), true);
  });
});
