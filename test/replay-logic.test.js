'use strict';
// The maths of the replay (public/js/replay-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, Object, String });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'replay-logic.js'), 'utf8'), ctx, { filename: 'replay-logic.js' });
const delay = (entries, i, speed) => { ctx.__e = entries; return vm.runInContext(`replayDelay(__e, ${i}, ${speed})`, ctx); };
const desks = (base, entries, upto) => { ctx.__b = base; ctx.__e = entries; return vm.runInContext(`replayDesks(__b, __e, ${upto}, 1000)`, ctx); };

describe('replayDelay', () => {
  const e = [{ t: 0 }, { t: 100 }, { t: 60000 }, { t: 60000 + 8000 }];
  it('waits a little before the first entry', () => assert.equal(delay(e, 0, 10), 500));
  it('is the gap divided by the speed, but never shorter than 160 ms and never longer than 1.6 s', () => {
    assert.equal(delay(e, 1, 10), 160);        // 100 ms / 10: too quick to see
    assert.equal(delay(e, 2, 10), 1600);       // a minute / 10: cut to the longest wait
    assert.equal(delay(e, 3, 10), 800);        // 8 s / 10
    assert.equal(delay(e, 3, 5), 1600);        // 8 s / 5 = 1.6 s
  });
  it('copes with entries that are not in time order or a bad speed', () => {
    assert.equal(delay([{ t: 500 }, { t: 100 }], 1, 10), 160);
    assert.equal(delay([{ t: 0 }, { t: 4000 }], 1, 0), 1600);
  });
});

describe('replayDesks', () => {
  const base = { main: { id: 'main', status: 'done', activity: 'old' }, 'lead-qa': { id: 'lead-qa', status: 'working', activity: 'old' } };
  const log = [
    { t: 1, desk: 'lead-qa', status: 'working', text: 'Read a.js' },
    { t: 2, desk: 'main', status: 'waiting', text: 'needs your approval' },
    { t: 3, desk: 'gone', status: 'working', text: 'x' },
    { t: 4, desk: 'lead-qa', status: 'done', text: 'task finished' },
  ];
  it('starts every desk idle, then plays the entries up to the one asked for', () => {
    const d0 = desks(base, log, -1);
    assert.equal(d0.main.status, 'idle');
    assert.equal(d0['lead-qa'].activity, '');
    const d1 = desks(base, log, 1);
    assert.equal(d1['lead-qa'].status, 'working');
    assert.equal(d1['lead-qa'].activity, 'Read a.js');
    assert.equal(d1.main.status, 'waiting');
    const d3 = desks(base, log, 3);
    assert.equal(d3['lead-qa'].status, 'done');
  });
  it('skips a desk that is not there any more, and does not change the base', () => {
    const d = desks(base, log, 3);
    assert.equal(Object.keys(d).includes('gone'), false);
    assert.equal(base.main.status, 'done');
    assert.equal(base['lead-qa'].activity, 'old');
  });
  it('copes with no base or a bad entry', () => {
    assert.equal(Object.keys(desks(undefined, [null, { desk: 5 }], 1)).length, 0);
  });
});
