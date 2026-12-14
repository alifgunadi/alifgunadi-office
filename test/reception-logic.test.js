'use strict';
// The receptionist's answers (public/js/reception-logic.js), run in a vm without a browser.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, Date, String, Array });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'reception-logic.js'), 'utf8'), ctx, { filename: 'reception-logic.js' });
ctx.info = {
  now: new Date(2026, 0, 5, 14, 7),
  desks: [
    { id: 'main', label: 'Alif Gunadi', status: 'working' },
    { id: 'a', label: 'Lead UX', status: 'working' },
    { id: 'b', label: 'Lead QA', status: 'waiting' },
    { id: 'c', label: 'Lead DBA', status: 'idle' },
    { id: 'guest:x', label: 'plugin', status: 'idle', guest: true },
    { id: 'guest:tamu', label: 'Guest', status: 'idle', guest: true, placeholder: true },
  ],
};
const run = (code) => vm.runInContext(code, ctx);

describe('receptionAnswer', () => {
  it('answers every action with a bubble line that fits (18 characters) and a longer text', () => {
    for (const id of run('RECEPTION_ACTIONS.map((a) => a.id)')) for (const n of [0, 1, 2, 3, 7, -1, NaN]) {
      const a = run(`receptionAnswer(${JSON.stringify(id)}, info, ${n})`);
      assert.ok(a.say.length > 0 && a.say.length <= 18, `${id}/${n}: "${a.say}"`);
      assert.ok(a.text.length >= a.say.length - 2, id);
      assert.ok(a.icon);
    }
  });
  it('counts the real agents only: not him, not the placeholder visitor', () => {
    const s = run('receptionAnswer("status", info, 0)');
    assert.match(s.text, /1 of 3 agents/);
    assert.match(s.text, /Lead UX/);
    assert.match(run('receptionAnswer("attention", info, 0)').text, /Lead QA/);
    assert.match(run('receptionAnswer("guests", info, 0)').say, /1 guest/);
  });
  it('says there is nobody when nothing waits and no guest is there', () => {
    ctx.info2 = { now: new Date(2026, 0, 5, 9, 0), desks: [{ id: 'guest:tamu', placeholder: true, guest: true, status: 'idle', label: 'Guest' }] };
    assert.match(run('receptionAnswer("guests", info2, 0)').say, /No guests yet/);
    assert.match(run('receptionAnswer("attention", info2, 0)').say, /All clear/);
  });
  it('greets by the time of day and tells the time', () => {
    assert.equal(run('receptionGreeting(8)'), 'Good morning');
    assert.equal(run('receptionGreeting(13)'), 'Good afternoon');
    assert.equal(run('receptionGreeting(16)'), 'Good afternoon');
    assert.equal(run('receptionGreeting(22)'), 'Good evening');
    assert.equal(run('receptionAnswer("time", info, 0)').say, "It's 14:07");
  });
  it('survives missing input', () => {
    assert.equal(run('receptionAnswer("nope", null, 0)').say, '');
    assert.ok(run('receptionAnswer("status", null, 0)').text.length > 0);
  });
});

describe('greeting rules', () => {
  it('greets when he comes near after being away, then waits', () => {
    assert.equal(run('receptionShouldGreet(100, true, 0, 1000)'), true);
    assert.equal(run('receptionShouldGreet(300, true, 0, 1000)'), false);
    assert.equal(run('receptionShouldGreet(100, false, 0, 1000)'), false);
    assert.equal(run('receptionShouldGreet(100, true, 1000, 2000)'), false);
    assert.equal(run('receptionShouldGreet(100, true, 1000, 1000 + RECEPTION_GREET_GAP_MS)'), true);
  });
  it('has a cooldown between questions', () => {
    assert.equal(run('receptionReady(0, 5)'), true);
    assert.equal(run('receptionReady(100, 200)'), false);
    assert.equal(run('receptionReady(100, 100 + RECEPTION_COOLDOWN_MS)'), true);
  });
});
