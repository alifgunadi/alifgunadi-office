'use strict';
// When a paper plane flies between desks (public/js/flights-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Map });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'flights-logic.js'), 'utf8'), ctx, { filename: 'flights-logic.js' });
const map = (o) => new Map(Object.entries(o).map(([id, status]) => [id, { id, status }]));
const run = (a, b) => { ctx.__a = a; ctx.__b = b; return JSON.parse(vm.runInContext('JSON.stringify(flightsFor(__a, __b, "main"))', ctx)); };

describe('flightsFor', () => {
  it('sends a plane out when a desk starts working and back when it is done', () => {
    assert.deepEqual(run(map({ main: 'idle', qa: 'idle' }), map({ main: 'idle', qa: 'working' })), [{ from: 'main', to: 'qa', kind: 'out' }]);
    assert.deepEqual(run(map({ main: 'idle', qa: 'working' }), map({ main: 'idle', qa: 'done' })), [{ from: 'qa', to: 'main', kind: 'back' }]);
  });
  it('flies nothing without a previous state, for the main desk, for new desks or for unchanged desks', () => {
    assert.deepEqual(run(new Map(), map({ qa: 'working' })), []);
    assert.deepEqual(run(map({ main: 'idle' }), map({ main: 'working' })), []);
    assert.deepEqual(run(map({ main: 'idle' }), map({ main: 'idle', qa: 'working' })), []);
    assert.deepEqual(run(map({ qa: 'working' }), map({ qa: 'working' })), []);
  });
  it('caps the flights from one message', () => {
    const a = {}, b = {};
    for (let i = 0; i < 9; i++) { a['d' + i] = 'idle'; b['d' + i] = 'working'; }
    assert.equal(run(map(a), map(b)).length, 4);
  });
});

describe('flightAt', () => {
  const at = (u) => { ctx.__u = u; return JSON.parse(vm.runInContext(`JSON.stringify(flightAt(0, 0, 100, 200, ${u}))`, ctx)); };
  it('starts and ends on the desks and is highest in the middle', () => {
    assert.deepEqual([at(0).x, at(0).y, at(0).z], [0, 0, 30]);
    assert.equal(at(1).x, 100); assert.equal(at(1).y, 200);
    assert.ok(at(0.5).z > at(0.1).z && at(0.5).z > at(0.9).z);
  });
});
