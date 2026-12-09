'use strict';
// What the agent card shows (public/js/agent-detail.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Array, String, RegExp });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'agent-detail.js'), 'utf8'), ctx, { filename: 'agent-detail.js' });
const detail = (log, desk, id, now) => { ctx.__a = [log, desk, id, now]; return vm.runInContext('agentDetail(__a[0], __a[1], __a[2], __a[3])', ctx); };
const ago = (ms) => { ctx.__ms = ms; return vm.runInContext('agoText(__ms)', ctx); };

describe('agoText', () => {
  it('says it in seconds, minutes and hours, and nothing for a bad value', () => {
    assert.equal(ago(1000), 'baru saja');
    assert.equal(ago(12000), '12 dtk');
    assert.equal(ago(5 * 60000 + 3000), '5 mnt');
    assert.equal(ago(2 * 3600000), '2 jam');
    assert.equal(ago(-5), '');
    assert.equal(ago(NaN), '');
  });
});

describe('agentDetail', () => {
  const now = 1_000_000;
  const log = [
    { t: now - 90000, desk: 'lead-qa', status: 'working', text: 'Read a.js' },
    { t: now - 80000, desk: 'main', status: 'working', text: 'thinking...' },
    { t: now - 60000, desk: 'lead-qa', status: 'working', text: 'Bash failed' },
    { t: now - 10000, desk: 'lead-qa', status: 'done', text: 'task finished' },
  ];

  it('keeps only this agent, newest first, with how long ago and the counts', () => {
    const d = detail(log, { status: 'done', updatedAt: now - 10000 }, 'lead-qa', now);
    assert.deepEqual(Array.from(d.recent, (e) => e.text), ['task finished', 'Bash failed', 'Read a.js']);
    assert.equal(d.recent[0].ago, '10 dtk');
    assert.equal(d.since, '10 dtk');
    assert.equal(d.counts.total, 3);
    assert.equal(d.counts.failures, 1);
    assert.equal(d.counts.finished, 1);
    assert.equal(d.status, 'done');
  });

  it('shows at most 8 activities, and copes with no log, no desk or a bad log', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ t: now - i, desk: 'x', status: 'working', text: 'e' + i }));
    assert.equal(detail(many, { status: 'working' }, 'x', now).recent.length, 8);
    const d = detail(undefined, undefined, 'x', now);
    assert.equal(d.status, 'idle');
    assert.equal(d.recent.length, 0);
    assert.equal(d.since, '');
    assert.equal(detail([null, 5, { desk: 'x', t: now }], null, 'x', now).counts.total, 1);
  });
});

describe('agentLoad', () => {
  it('counts the agents that are working out of all agents, without AlifGunadi himself', () => {
    ctx.__d = [{ id: 'main', status: 'working' }, { id: 'lead-qa', status: 'working' }, { id: 'lead-ux', status: 'idle' }, { id: 'lead-ui', status: 'done' }];
    const r = vm.runInContext('agentLoad(__d)', ctx);
    assert.equal(r.active, 1);
    assert.equal(r.total, 3);
    assert.deepEqual(JSON.parse(JSON.stringify(vm.runInContext('agentLoad(undefined)', ctx))), { active: 0, total: 0 });
  });
});
