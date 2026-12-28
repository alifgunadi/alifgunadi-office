'use strict';
// Element chart: the 6x6 matrix, the defence profile of every pet, the dual-element clamp and the roster balance.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run } = loadBattle(['battle-data.js', 'battle-type.js']);
const EL = ['water', 'fire', 'metal', 'nature', 'wind', 'earth'];
const SYM = { 1: 'S', 0: 'N', '-1': 'W' };

describe('type chart', () => {
  it('matches the 6x6 matrix', () => {
    const want = {
      water: 'NSSNWW', fire: 'WNSSNW', metal: 'WWNSSN', nature: 'NWWNSS', wind: 'SNWWNS', earth: 'SSNWWN',
    };
    for (const a of EL) {
      const row = EL.map((d) => SYM[run(`battleTypeScore("${a}", "${d}")`)]).join('');
      assert.equal(row, want[a], a);
    }
  });
  it('is antisymmetric and never throws on unknown elements', () => {
    for (const a of EL) for (const d of EL) assert.equal(run(`battleTypeScore("${a}", "${d}")`), 0 - run(`battleTypeScore("${d}", "${a}")`));
    assert.equal(run('battleTypeScore("x", "fire")'), 0);
  });
  it('gives only three multipliers', () => {
    assert.deepEqual(run('battleTypeMul(1)'), [3, 2]);
    assert.deepEqual(run('battleTypeMul(0)'), [1, 1]);
    assert.deepEqual(run('battleTypeMul(-1)'), [2, 3]);
    const seen = new Set();
    for (const a of EL) for (const p of run('BATTLE_PETS')) seen.add(run(`battleTypeMul(battleTypeScoreVs("${a}", ${JSON.stringify(p.elements)}))`).join('/'));
    assert.deepEqual([...seen].sort(), ['1/1', '2/3', '3/2']);
  });
  it('clamps a sum beyond one step', () => {
    assert.equal(run('battleTypeScoreVs("water", ["fire", "metal"])'), 1);
    assert.equal(run('battleTypeScoreVs("water", ["wind", "earth"])'), -1);
    assert.equal(run('battleTypeScoreVs("water", ["fire", "wind"])'), 0);
  });
  it('matches the defence profile of every pet', () => {
    const want = {
      obsidrake: 'NWWNSS', vanekite: 'WNSSNW', abacowl: 'NSSNWW', rootrace: 'WNSSNW', nimbridge: 'WWNSSN', flowtter: 'NWWNSS',
      forgelynx: 'SNWWNS', pixifly: 'SSNWWN', stratamole: 'WWNSSN', pipeel: 'SNWWNS', silksentry: 'NSSNWW', lockadillo: 'SSNWWN',
    };
    for (const p of run('BATTLE_PETS')) {
      const row = EL.map((a) => SYM[run(`battleTypeScoreVs("${a}", ${JSON.stringify(p.elements)})`)]).join('');
      assert.equal(row, want[p.id], p.id);
      assert.equal(row.split('S').length - 1, 2); assert.equal(row.split('W').length - 1, 2);
    }
  });
  it('is balanced 4 strong, 4 normal and 4 weak per skill element across the roster', () => {
    for (const a of EL) {
      const c = { 1: 0, 0: 0, '-1': 0 };
      for (const p of run('BATTLE_PETS')) c[run(`battleTypeScoreVs("${a}", ${JSON.stringify(p.elements)})`)]++;
      assert.deepEqual(c, { 1: 4, 0: 4, '-1': 4 }, a);
    }
  });
});
