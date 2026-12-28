'use strict';
// EXP curve, level derivation, gains, unlocks and Rival Sync, checked against the design fixtures and examples.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run } = loadBattle(['battle-data.js', 'battle-exp.js']);
const gain = (own, opp, out, n) => run(`battleExpGain(${own}, ${opp}, "${out}", ${n})`);

describe('curve', () => {
  it('matches the full total EXP fixture', () => {
    const want = [0, 10, 38, 92, 180, 310, 490, 728, 1032, 1410, 1870, 2420, 3068, 3822, 4690, 5680, 6800, 8058, 9462, 11020, 12740, 14630, 16698, 18952, 21400, 24050, 26910, 29988, 33292, 36830];
    assert.deepEqual(want.map((_, i) => run(`battleTotal(${i + 1})`)), want);
    // the sum of need(L) gives the same totals
    let sum = 0;
    for (let l = 1; l < 30; l++) { assert.equal(run(`battleTotal(${l})`), sum); sum += run(`battleNeed(${l})`); }
    assert.equal(run('battleTotal(30)'), sum);
    assert.equal(run('battleExpMax()'), 36830);
  });
  it('keeps need positive and derives the level from EXP', () => {
    for (let l = 1; l <= 30; l++) assert.ok(run(`battleNeed(${l})`) > 0);
    assert.deepEqual([0, 9, 10, 37, 38, 1409, 1410, 36829, 36830, 99999].map((e) => run(`battleLevelOf(${e})`)), [1, 1, 2, 2, 3, 9, 10, 29, 30, 30]);
    assert.equal(run('battleLevelOf(-5)'), 1);
    assert.equal(run('battleLevelOf(NaN)'), 1);
  });
});

describe('gains', () => {
  it('EX1: first win at level 1', () => {
    assert.equal(gain(1, 1, 'win', 1), 10);
    assert.equal(gain(1, 1, 'loss', 1), 2);
    const r = run('battleApplyExp(0, 10, battlePetById("obsidrake"))');
    assert.equal(r.exp, 10); assert.equal(r.after, 2);
    assert.deepEqual(r.unlocks, [{ level: 2, skillId: 'clay-slam' }]);
  });
  it('EX2: Rival Sync then a win and a loss', () => {
    assert.equal(run('battleLevelOf(1500)'), 10);
    assert.equal(run('battleLevelOf(50)'), 3);
    assert.equal(run('battleRivalSync(50, 10)'), 1032);
    assert.equal(gain(10, 9, 'win', 1), 72);
    assert.equal(run('battleLevelOf(1500 + 72)'), 10);
    assert.equal(gain(9, 10, 'loss', 1), 27);
    assert.equal(1032 + 27, 1059);
  });
  it('EX3: rematch decay', () => {
    assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((n) => gain(10, 9, 'win', n)), [72, 36, 18, 9, 4, 2, 1, 0]);
    assert.equal(gain(10, 9, 'win', 500), 0);
  });
  it('EX4: several levels at once, in order', () => {
    assert.equal(gain(1, 4, 'win', 1), 52);
    const r = run('battleApplyExp(0, 52, battlePetById("obsidrake"))');
    assert.deepEqual(r.levelUps, [2, 3]);
    assert.equal(r.after, 3);
    assert.deepEqual(r.unlocks, [{ level: 2, skillId: 'clay-slam' }]);
    const big = run('battleApplyExp(0, 100, battlePetById("obsidrake"))');
    assert.deepEqual(big.unlocks, [{ level: 2, skillId: 'clay-slam' }, { level: 4, skillId: 'bedrock-slam' }]);
  });
  it('EX5: a loss', () => assert.equal(gain(6, 7, 'loss', 1), 19));
  it('EX6: the cap', () => {
    const r = run('battleApplyExp(36800, 72, battlePetById("obsidrake"))');
    assert.equal(r.exp, 36830); assert.equal(r.after, 30); assert.equal(r.max, true);
  });
  it('EX7: far above the opponent gives nothing', () => assert.equal(gain(20, 5, 'win', 1), 0));
  it('gives 0 for fled and interrupted, and caps the bonus at +50%', () => {
    assert.equal(gain(1, 5, 'fled', 1), 0);
    assert.equal(gain(1, 5, 'interrupted', 1), 0);
    assert.equal(gain(1, 10, 'win', 1), Math.floor(10 * 10 * 150 / 100));
    assert.equal(gain(1, 1, 'draw', 1), 2);
  });
  it('never takes EXP away', () => {
    assert.equal(run('battleApplyExp(500, -10).exp'), 500);
  });
});

describe('Rival Sync', () => {
  it('lifts a lower pet to player level minus one and never lowers', () => {
    assert.equal(run('battleRivalSync(0, 5)'), 92);
    assert.equal(run('battleRivalSync(100, 5)'), 100);
    assert.equal(run('battleRivalSync(5000, 5)'), 5000);
    assert.equal(run('battleRivalSync(0, 1)'), 0);
    assert.equal(run('battleRivalSync(0, 2)'), 0);
    assert.equal(run('battleRivalSync(0, 3)'), 10);
  });
});
