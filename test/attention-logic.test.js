'use strict';
// The "needs attention" list (public/js/attention-logic.js, with agoText from agent-detail.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, Array, isFinite });
for (const f of ['agent-detail.js', 'attention-logic.js']) vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', f), 'utf8'), ctx, { filename: f });
const run = (code) => vm.runInContext(code, ctx);
const ids = (desks, now) => run(`attentionList(${JSON.stringify(desks)}, ${now}).map((x) => x.id).join(',')`);

describe('attentionList', () => {
  it('keeps only waiting desks, the longest wait first', () => {
    const desks = [
      { id: 'lead-qa', status: 'waiting', updatedAt: 5000 },
      { id: 'lead-ui', status: 'working', updatedAt: 1000 },
      { id: 'main', status: 'waiting', updatedAt: 2000 },
      { id: 'lead-dba', status: 'idle' },
    ];
    assert.equal(ids(desks, 10000), 'main,lead-qa');
  });
  it('puts a desk without a time last, and breaks ties by id', () => {
    assert.equal(ids([{ id: 'b', status: 'waiting' }, { id: 'a', status: 'waiting' }, { id: 'c', status: 'waiting', updatedAt: 1 }], 100), 'c,a,b');
  });
  it('says how long, or nothing when unknown', () => {
    assert.equal(run('attentionList([{ id: "x", status: "waiting", updatedAt: 0 }], 300000)[0].since'), '5 mnt');
    assert.equal(run('attentionList([{ id: "x", status: "waiting" }], 300000)[0].since'), '');
  });
  it('survives rubbish', () => {
    assert.equal(run('attentionList(null, 1).length'), 0);
    assert.equal(run('attentionList([null, {}, { id: 3, status: "waiting" }], 1).length'), 0);
  });
});

describe('attentionKey', () => {
  it('depends on the set of desks, not on the time', () => {
    assert.equal(run('attentionKey(attentionList([{ id: "a", status: "waiting", updatedAt: 1 }], 1000))'), run('attentionKey(attentionList([{ id: "a", status: "waiting", updatedAt: 1 }], 900000))'));
    assert.equal(run('attentionKey([])'), '');
  });
});
