'use strict';
// Where the pet stands next to AlifGunadi and which way it faces (public/js/pet-follow.js on top of nav.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Float32Array, Int32Array, Uint8Array, Infinity, Set });
for (const f of ['nav.js', 'pet-follow.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8'), ctx, { filename: f });
const run = (code) => vm.runInContext(code, ctx);
const grid = (obstacles, w = 400, h = 300) => { ctx.__obs = obstacles; return run(`buildNavGrid({ w: ${w}, h: ${h} }, __obs)`); };
const candidates = (g, pet, owner, s) => { ctx.__g = g; ctx.__pet = pet; ctx.__owner = owner; ctx.__s = s; return run('petCandidates(__g, __pet, __owner, __s)'); };

describe('petCandidates', () => {
  it('lists free places on the rings around the owner, none closer than the gap, the one nearest to the pet first', () => {
    const g = grid([]);
    const owner = { x: 200, y: 150 }, pet = { x: 380, y: 150 };
    const list = candidates(g, pet, owner);
    assert.ok(list.length > 0);
    for (const [x, y] of list) assert.ok(Math.hypot(x - owner.x, y - owner.y) >= run('PET_GAP') - 0.001);
    const dist = (c) => Math.hypot(c[0] - pet.x, c[1] - pet.y);
    assert.ok(dist(list[0]) <= dist(list[list.length - 1]) + 40, 'the pet\'s side comes first');
    assert.ok(list[0][0] > owner.x, 'the pet is to his right, so is the first place');
  });

  it('leaves out places inside furniture and places off the floor', () => {
    const owner = { x: 200, y: 150 };
    const g = grid([{ x0: 215, y0: 0, x1: 400, y1: 300 }]); // furniture along his right side
    const list = candidates(g, { x: 380, y: 150 }, owner);
    ctx.__g = g;
    assert.ok(list.length > 0, 'the free side still offers places');
    for (const [x, y] of list) {
      assert.equal(run(`navFree(__g, ${x}, ${y})`), true);
      assert.ok(x < 215, 'nothing inside the furniture');
    }
    const edge = candidates(grid([]), { x: 20, y: 20 }, { x: 5, y: 5 });
    for (const [x, y] of edge) assert.ok(x >= 0 && y >= 0, 'nothing off the floor');
  });

  it("puts the owner's spots first (they get a bonus), skipping the ones that are blocked", () => {
    const g = grid([{ x0: 190, y0: 200, x1: 260, y1: 230 }]);
    const owner = { x: 200, y: 150, spots: [[200, 210], [300, 150]] }; // the first spot is inside furniture
    const list = candidates(g, { x: 340, y: 150 }, owner);
    assert.deepEqual(Array.from(list[0]), [300, 150]); // arrays made in the vm are of another realm: copy them before deepEqual
    assert.ok(!list.some(([x, y]) => x === 200 && y === 210), 'a blocked spot is not offered');
  });

  it('gives nothing when the owner is boxed in on every ring', () => {
    const g = grid([{ x0: 0, y0: 0, x1: 400, y1: 300 }]);
    assert.equal(candidates(g, { x: 10, y: 10 }, { x: 200, y: 150 }).length, 0);
  });

  it('with the pet scale, a place where its body would reach into a wall comes after the places where it fits', () => {
    const g = grid([{ x0: 0, y0: 0, x1: 4, y1: 300 }]); // a wall along the left edge of the floor
    const owner = { x: 60, y: 150 }, pet = { x: 20, y: 150 }; // the pet is between him and the wall
    const plain = candidates(g, pet, owner), roomy = candidates(g, pet, owner, 0.8);
    ctx.__g = g;
    const fits = ([x, y]) => run(`petFits(__g, ${x}, ${y}, petFaceToward(${x}, ${y}, { x: 60, y: 150 }), 0.8)`);
    assert.equal(fits(plain[0]), false, 'without the scale the nearest place (by the wall) comes first, though the tail would be in the wall');
    assert.equal(fits(roomy[0]), true, 'with the scale the first place leaves room for the whole body');
    assert.equal(roomy.length, plain.length, 'no place is dropped: the tight ones are a last resort');
  });
});

describe('petFits', () => {
  it('checks the whole body, nose to tail and side to side, in the way it faces', () => {
    const g = grid([{ x0: 0, y0: 0, x1: 4, y1: 300 }]); // a wall along the left edge
    ctx.__g = g;
    const fits = (x, fx, fy) => run(`petFits(__g, ${x}, 150, [${fx}, ${fy}], 0.8)`);
    assert.equal(fits(40, 1, 0), false, 'facing right 40 from the wall: the tail (about 42 long) is in it');
    assert.equal(fits(40, -1, 0), true, 'facing the wall: only the nose (about 26) points at it');
    assert.equal(fits(60, 1, 0), true, 'far enough from the wall');
    assert.equal(fits(10, 0, 1), false, 'facing along the wall: its side is in it');
    assert.equal(fits(30, 0, 1), true);
  });
});

describe('petNeedsWalk / petArrived', () => {
  it('starts to walk only beyond gap + slack and stops a little inside the gap (no shuffling)', () => {
    const near = (d) => run(`petNeedsWalk({ x: ${d}, y: 0 }, { x: 0, y: 0 })`);
    assert.equal(near(run('PET_GAP')), false);
    assert.equal(near(run('PET_GAP + PET_SLACK')), false);
    assert.equal(near(run('PET_GAP + PET_SLACK + 1')), true);
    const arrived = (d) => run(`petArrived({ x: ${d}, y: 0 }, { x: 0, y: 0 })`);
    assert.equal(arrived(run('PET_GAP + PET_STOP')), true);
    assert.equal(arrived(run('PET_GAP + PET_STOP + 1')), false);
    assert.ok(run('PET_STOP < PET_SLACK'), 'a walk ends before a new one could begin');
  });
});

describe('petSettled', () => {
  const settled = (pet, goal, owner) => run(`petSettled(${JSON.stringify(pet)}, ${JSON.stringify(goal)}, ${JSON.stringify(owner)})`);
  const goal = { x: 100, y: 100, for: { x: 100, y: 40 } };
  it('is true at the chosen place while the owner stays near where he was', () => {
    assert.equal(settled({ x: 103, y: 100 }, goal, { x: 110, y: 45 }), true);
  });
  it('is false away from the place, with no goal, or once the owner has moved on', () => {
    assert.equal(settled({ x: 130, y: 100 }, goal, { x: 100, y: 40 }), false);
    assert.equal(settled({ x: 100, y: 100 }, null, { x: 100, y: 40 }), false);
    assert.equal(settled({ x: 100, y: 100 }, goal, { x: 300, y: 40 }), false);
  });
});

describe('petAxis', () => {
  const axis = (cur, dx, dy) => JSON.stringify(run(`petAxis(${JSON.stringify(cur)}, ${dx}, ${dy})`));
  it('snaps a direction to a world axis', () => {
    assert.equal(axis([0, 1], 10, 1), '[1,0]');
    assert.equal(axis([1, 0], 1, -10), '[0,-1]');
    assert.equal(axis([1, 0], -5, 0), '[-1,0]');
    assert.equal(axis([0, 1], 0, -5), '[0,-1]');
  });
  it('keeps the current axis on a near-diagonal so the pet does not flicker', () => {
    assert.equal(axis([1, 0], 10, 11), '[1,0]');
    assert.equal(axis([0, 1], 11, 10), '[0,1]');
  });
  it('keeps the way it faces when there is no direction', () => {
    assert.equal(axis([0, -1], 0, 0), '[0,-1]');
  });
});

describe('riding', () => {
  const moving = (a) => { ctx.__a = a; return run('petOwnerMoving(__a)'); };
  it('counts a manual walk, a trip and a stroll as moving, and nothing else', () => {
    assert.equal(moving({ man: { mode: 'walking' }, dir: 0, st: null }), true);
    assert.equal(moving({ man: { mode: 'standing' }, dir: 1, st: null }), false, 'under manual control only a walk counts');
    assert.equal(moving({ man: { mode: 'conversing' }, dir: 0, st: null }), false);
    assert.equal(moving({ man: null, dir: 1, st: null }), true);
    assert.equal(moving({ man: null, dir: -1, st: null }), true);
    assert.equal(moving({ man: null, dir: 0, st: { p: 3 } }), true);
    assert.equal(moving({ man: null, dir: 0, st: null }), false);
    assert.equal(moving(undefined), false);
  });
  it('takes longer to reach him from afar, within limits', () => {
    const secs = (d) => run(`petRideSecs(${d})`);
    assert.equal(secs(0), 0.22);
    assert.equal(secs(30), 0.22);
    assert.ok(secs(350) > 0.22 && secs(350) < 0.9);
    assert.equal(secs(5000), 0.9);
  });
  it('goes faster the higher the dragon is, up to the boost', () => {
    const sp = (l) => run(`petFlySpeed(${l})`);
    assert.equal(sp(0), 1);
    assert.ok(Math.abs(sp(1) - run('PET_FLY_BOOST')) < 1e-9);
    assert.ok(sp(0.5) > 1 && sp(0.5) < sp(1));
  });
  it('eases from 0 to 1 and stays inside that range', () => {
    const e = (t) => run(`petRideEase(${t})`);
    assert.equal(e(0), 0);
    assert.equal(e(1), 1);
    assert.equal(e(2), 1);
    assert.equal(e(-1), 0);
    assert.ok(e(0.5) > 0.5 && e(0.5) < 1);
  });
});
