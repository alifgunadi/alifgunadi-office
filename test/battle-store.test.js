'use strict';
// Saved duel progress: loading with per-field validation, Rival Sync on accept, and applying finished duels.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run, raw } = loadBattle(['battle-data.js', 'battle-exp.js', 'battle-store-logic.js']);
const J = JSON.stringify;
const T = new Date(2026, 11, 16, 10, 0, 0).getTime();
const parse = (o) => run(`(() => { const s = battleStoreParse(${J(typeof o === 'string' ? o : J(o))}); return JSON.parse(battleStoreSerialize(s)); })()`);

describe('loading', () => {
  it('restores a valid blob', () => {
    const blob = { v: 1, exp: { main: 120, 'lead-security': 40 }, rec: { 'lead-security': { w: 2, l: 1, d: 0, f: 3, t: T } }, day: '2026-12-16', n: { 'lead-security': 3 }, streak: { cur: 2, best: 5 } };
    assert.deepEqual(parse(blob), blob);
  });
  it('starts fresh for text that cannot be used', () => {
    const fresh = { v: 1, exp: {}, rec: {}, day: '', n: {}, streak: { cur: 0, best: 0 } };
    for (const t of ['', 'not json', '[]', 'null', '{"v":2}', '{"v":1', J({ v: 1 }).padEnd(100001, ' ')]) assert.deepEqual(parse(t), fresh, t.slice(0, 20));
    assert.deepEqual(raw('battleStoreSerialize(battleStoreParse(null))') && parse('{}'), fresh);
  });
  it('drops invalid entries one by one and clamps counters', () => {
    const out = parse({
      v: 1,
      exp: { main: 99999, stranger: 5, 'lead-ui': -3, 'lead-qa': 'x', 'lead-dba': 12.9, __proto__: 4 },
      rec: { 'lead-ui': { w: 1000000, l: 1, d: 1, f: 1, t: 5 }, main: { w: 1, l: 1, d: 1, f: 1, t: 1 }, 'lead-qa': { w: 'a', l: 1, d: 1, f: 1 }, 'lead-dba': null },
      day: 'yesterday', n: { 'lead-ui': 4 }, streak: { cur: 9, best: 3 },
    });
    assert.deepEqual(out.exp, { main: 36830, 'lead-dba': 12 });
    assert.deepEqual(out.rec, { 'lead-ui': { w: 999999, l: 1, d: 1, f: 1, t: 5 } });
    assert.equal(out.day, ''); assert.deepEqual(out.n, {});
    assert.deepEqual(out.streak, { cur: 3, best: 3 });
  });
});

describe('Rival Sync', () => {
  it('lifts an agent pet when the player is more than one level above, and only that pet', () => {
    raw('S = battleStoreNew(); S.exp.main = 1500; S.exp["lead-ui"] = 50;');
    assert.equal(run('battleStoreSync(S, "lead-ui")'), true);
    assert.equal(run('S.exp["lead-ui"]'), 1032);
    assert.equal(run('battleStoreSync(S, "lead-ui")'), false);
    assert.equal(run('battleStoreSync(S, "main")'), false);
    assert.equal(run('battleStoreSync(S, "guest:x")'), false);
    assert.equal(run('S.exp.main'), 1500);
  });
});

describe('finishing a duel', () => {
  const finish = (o) => run(`battleStoreFinish(S, ${J({ agentId: 'product-manager', playerLevel: 1, oppLevel: 1, now: T, ...o })})`);
  it('applies the first win: EXP, record, streak, daily counter', () => {
    raw('S = battleStoreNew();');
    const r = finish({ result: 'win' });
    assert.equal(r.player.gain, 10); assert.equal(r.player.after, 2);
    assert.deepEqual(r.player.unlocks, [{ level: 2, skillId: 'clay-slam' }]);
    assert.equal(r.agent.gain, 2);
    assert.deepEqual(run('S.rec["product-manager"]'), { w: 1, l: 0, d: 0, f: 0, t: T });
    assert.deepEqual(run('S.streak'), { cur: 1, best: 1 });
    assert.equal(run('S.n["product-manager"]'), 1);
    assert.equal(run('S.day'), '2026-12-16');
  });
  it('halves the gain for a rematch the same day and starts over the next day', () => {
    raw('S = battleStoreNew();');
    finish({ result: 'win', oppLevel: 9, playerLevel: 10 });
    assert.equal(finish({ result: 'win', oppLevel: 9, playerLevel: 10 }).player.gain, 36);
    assert.equal(run('S.n["product-manager"]'), 2);
    assert.equal(finish({ result: 'win', oppLevel: 9, playerLevel: 10, now: T + 86400000 }).player.gain, 72);
    assert.equal(run('S.n["product-manager"]'), 1);
  });
  it('gives the pet agent the loser or winner share from its own point of view', () => {
    raw('S = battleStoreNew();');
    const r = finish({ result: 'loss', playerLevel: 6, oppLevel: 7 });
    assert.equal(r.player.gain, 19);
    assert.equal(r.agent.gain, 48);
    assert.deepEqual(run('S.rec["product-manager"]'), { w: 0, l: 1, d: 0, f: 0, t: T });
    assert.equal(run('S.streak.cur'), 0);
  });
  it('fled counts only in f, resets the streak and gives nothing; interrupted changes nothing but EXP stays', () => {
    raw('S = battleStoreNew();');
    finish({ result: 'win' }); finish({ result: 'win' });
    assert.equal(run('S.streak.cur'), 2);
    const f = finish({ result: 'fled' });
    assert.equal(f.player.gain, 0); assert.equal(run('S.streak.cur'), 0); assert.equal(run('S.streak.best'), 2);
    assert.equal(run('S.rec["product-manager"].f'), 1);
    const before = run('JSON.stringify([S.rec, S.n, S.streak])');
    const i = finish({ result: 'interrupted', now: T + 5 });
    assert.equal(i.player.gain, 0);
    assert.equal(run('JSON.stringify([S.rec, S.n, S.streak])'), before);
    assert.equal(run('S.n["product-manager"]'), 2);
  });
  it('keeps the best streak and a draw gives a quarter to both', () => {
    raw('S = battleStoreNew();');
    const d = finish({ result: 'draw' });
    assert.equal(d.player.gain, 2); assert.equal(d.agent.gain, 2);
    assert.deepEqual(run('S.rec["product-manager"]'), { w: 0, l: 0, d: 1, f: 0, t: T });
  });
  it('survives a round trip through serialize and parse', () => {
    raw('S = battleStoreNew(); battleStoreFinish(S, { agentId: "lead-qa", result: "win", playerLevel: 1, oppLevel: 1, now: ' + T + ' });');
    assert.equal(run('battleStoreSerialize(battleStoreParse(battleStoreSerialize(S))) === battleStoreSerialize(S)'), true);
  });
});
