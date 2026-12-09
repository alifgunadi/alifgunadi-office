'use strict';
// When the "needs you" alert shows (public/js/alert-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Infinity, String, RegExp });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'alert-logic.js'), 'utf8'), ctx, { filename: 'alert-logic.js' });
const run = (code) => vm.runInContext(code, ctx);
const step = (st, now, input) => { ctx.__st = st; ctx.__in = input; return run('alertStep(__st, ' + now + ', __in)'); };
const fresh = () => run('alertState()');

describe('alertKind', () => {
  it('tells an approval from an input request, and null when the desk is not waiting', () => {
    ctx.__d = { status: 'waiting', activity: 'needs your approval' };
    assert.equal(run('alertKind(__d)'), 'approval');
    ctx.__d = { status: 'waiting', activity: 'waiting for your input' };
    assert.equal(run('alertKind(__d)'), 'input');
    ctx.__d = { status: 'working', activity: 'needs your approval' };
    assert.equal(run('alertKind(__d)'), null);
    assert.equal(run('alertKind(undefined)'), null);
  });
});

describe('alertStep', () => {
  it('sets the title while waiting and clears it afterwards', () => {
    const st = fresh();
    assert.equal(step(st, 0, { kind: 'approval', away: false, enabled: true }).title, '(!) Butuh approval');
    assert.equal(step(st, 1000, { kind: null, away: false, enabled: true }).title, null);
  });

  it('makes a noise only when the page is away, once per waiting spell', () => {
    const st = fresh();
    assert.equal(step(st, 0, { kind: 'input', away: false, enabled: true }).noise, false, 'in front of the user: no noise');
    step(st, 1000, { kind: null, away: true, enabled: true });
    assert.equal(step(st, 2000, { kind: 'input', away: true, enabled: true }).noise, true);
    assert.equal(step(st, 3000, { kind: 'input', away: true, enabled: true }).noise, false, 'the same spell makes no second noise');
  });

  it('keeps the cooldown between two spells', () => {
    const st = fresh();
    const on = { kind: 'approval', away: true, enabled: true }, off = { kind: null, away: true, enabled: true };
    assert.equal(step(st, 0, on).noise, true);
    step(st, 1000, off);
    assert.equal(step(st, 5000, on).noise, false, 'too soon after the last one');
    step(st, 6000, off);
    assert.equal(step(st, 31000, on).noise, true, 'after the cooldown');
  });

  it('does nothing when it is switched off', () => {
    const st = fresh();
    const r = step(st, 0, { kind: 'approval', away: true, enabled: false });
    assert.equal(r.title, null);
    assert.equal(r.noise, false);
  });
});
