'use strict';
// Stats per level, the seeded generator and the damage steps, checked against the worked examples of the design.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run } = loadBattle(['battle-data.js', 'battle-type.js', 'battle-damage.js']);
const J = JSON.stringify;
const hit = (p) => run(`battleHitSteps(${J(p)})`);
const base = { crit: false, roll: 85, guard: false, level: 1 };

describe('stats per level', () => {
  it('matches the Obsidrake table', () => {
    const rows = { 1: [124, 62, 60, 56], 5: [173, 86, 84, 78], 10: [235, 117, 114, 106], 20: [359, 179, 174, 162], 30: [483, 241, 234, 218] };
    for (const [l, [hp, atk, def, spd]] of Object.entries(rows)) {
      assert.deepEqual(run(`battleStatsAt(battlePetById("obsidrake"), ${l})`), { maxHp: hp, atk, def, spd }, 'level ' + l);
    }
  });
  it('has L1 stats equal to base and double HP', () => {
    for (const p of run('BATTLE_PETS')) {
      const s = run(`battleStatsAt(battlePetById("${p.id}"), 1)`);
      assert.deepEqual([s.maxHp, s.atk, s.def, s.spd], [p.baseStats.hp * 2, p.baseStats.atk, p.baseStats.def, p.baseStats.spd]);
    }
  });
});

describe('seeded generator', () => {
  const seq = (seed, n, k) => run(`(() => { const r = battleRngNew(${seed}); const o = []; for (let i = 0; i < ${k}; i++) o.push(battleRngInt(r, ${n})); return o; })()`);
  it('repeats the same sequence for the same seed and differs for another seed', () => {
    assert.deepEqual(seq(1234, 100, 50), seq(1234, 100, 50));
    assert.notDeepEqual(seq(1234, 100, 50), seq(1235, 100, 50));
  });
  it('stays inside 0..n-1 and uses every value of a small range', () => {
    const s = seq(7, 16, 2000);
    assert.ok(s.every((v) => v >= 0 && v < 16));
    assert.equal(new Set(s).size, 16);
  });
  it('is roughly uniform', () => {
    const s = seq(99, 4, 8000), c = [0, 0, 0, 0];
    s.forEach((v) => c[v]++);
    for (const n of c) assert.ok(n > 1800 && n < 2200, c.join());
  });
  it('draws crit before roll and keeps the roll in 85..100', () => {
    const d = run('(() => { const r = battleRngNew(5); const o = []; for (let i = 0; i < 500; i++) o.push(battleDrawHit(r, 1)); return o; })()');
    assert.ok(d.every((x) => x.roll >= 85 && x.roll <= 100));
    assert.ok(d.some((x) => x.crit) && d.some((x) => !x.crit));
    const same = run('(() => { const a = battleRngNew(5), b = battleRngNew(5); return [battleDrawHit(a, 1), battleDrawHit(b, 1)]; })()');
    assert.deepEqual(same[0], same[1]);
  });
  it('does not draw for sure hits and full accuracy', () => {
    assert.equal(run('(() => { const r = battleRngNew(3); battleDrawAccuracy(r, null); battleDrawAccuracy(r, 100); return r.s === battleRngNew(3).s; })()'), true);
    assert.equal(run('(() => { const r = battleRngNew(3); battleDrawAccuracy(r, 95); return r.s === battleRngNew(3).s; })()'), false);
  });
});

describe('damage steps', () => {
  it('WE1a: level 1 normal', () => {
    const p = { ...base, power: 40, atk: 62, def: 52, seb: true, score: 0 };
    assert.deepEqual([hit(p).d1, hit(p).d2, hit(p).d3, hit(p).d5], [19, 23, 23, 19]);
    assert.equal(hit({ ...p, roll: 100 }).d5, 23);
    assert.equal(hit({ ...p, crit: true }).d4, 34);
    assert.equal(hit({ ...p, crit: true }).d5, 28);
    assert.equal(hit({ ...p, crit: true, roll: 100 }).d5, 34);
  });
  it('WE1b: strong from the other side', () => {
    const p = { ...base, power: 40, atk: 58, def: 60, seb: true, score: 1 };
    assert.deepEqual([hit(p).d1, hit(p).d2, hit(p).d3, hit(p).d5], [15, 18, 27, 22]);
    assert.equal(hit({ ...p, crit: true, roll: 100 }).d5, 40);
    const rally = run('battleRallyPower(50, 124)');
    assert.equal(rally, 57);
    const r = hit({ ...base, power: 57, atk: 62, def: 52, seb: true, score: 0 });
    assert.deepEqual([r.d1, r.d2, r.d5], [27, 33, 28]);
  });
  it('WE2a/b/c', () => {
    assert.deepEqual(Object.values(hit({ ...base, power: 40, atk: 62, def: 52, seb: true, score: 1 })).slice(0, 5), [19, 23, 34, 34, 28]);
    const w = hit({ ...base, power: 40, atk: 62, def: 56, seb: true, score: -1 });
    assert.deepEqual([w.d1, w.d2, w.d3, w.d5], [17, 21, 14, 11]);
    const c = hit({ power: 55, atk: 68, def: 61, level: 2, seb: true, score: 1, crit: false, roll: 85, guard: false });
    assert.deepEqual([c.d1, c.d2, c.d3, c.d5], [26, 32, 48, 40]);
    assert.equal(hit({ power: 55, atk: 68, def: 61, level: 2, seb: true, score: 1, crit: false, roll: 100, guard: false }).d5, 48);
  });
  it('WE3: large level gap', () => {
    const a = { level: 20, atk: 179, def: 72, seb: true, crit: false, guard: false };
    const cf = hit({ ...a, power: 40, score: 0, roll: 85 });
    assert.deepEqual([cf.d1, cf.d2, cf.d5], [115, 143, 121]);
    assert.equal(hit({ ...a, power: 40, score: 0, roll: 85, crit: true }).d4, 214);
    assert.equal(hit({ ...a, power: 40, score: 0, roll: 85, crit: true }).d5, 181);
    const bs = hit({ ...a, power: 70, score: -1, roll: 100 });
    assert.deepEqual([bs.d1, bs.d2, bs.d3], [201, 251, 167]);
    assert.equal(hit({ ...a, power: 70, score: -1, roll: 93 }).d5, 155);
    assert.equal(hit({ ...a, power: 70, score: -1, roll: 94 }).d5, 156);
    const v = hit({ level: 5, power: 40, atk: 81, def: 174, seb: true, score: 1, crit: false, roll: 85, guard: false });
    assert.deepEqual([v.d1, v.d2, v.d3, v.d5], [10, 12, 18, 15]);
  });
  it('WE4: recoil case', () => {
    const p = { ...base, power: 70, atk: 68, def: 60, seb: true, score: -1 };
    assert.deepEqual([hit(p).d1, hit(p).d2, hit(p).d3, hit(p).d5, hit({ ...p, roll: 100 }).d5], [31, 38, 25, 21, 25]);
    assert.equal(run('Math.max(1, Math.floor(25 * 25 / 100))'), 6);
    assert.equal(run('Math.max(1, Math.floor(21 * 25 / 100))'), 5);
  });
  it('halves the damage when guarding and never goes below 1', () => {
    const p = { ...base, power: 40, atk: 62, def: 52, seb: true, score: 0, roll: 100 };
    assert.equal(hit({ ...p, guard: true }).d7, 11);
    assert.equal(hit({ level: 1, power: 1, atk: 1, def: 200, seb: false, score: -1, crit: false, roll: 85, guard: true }).d7, 1);
  });
  it('gives the smallest real level 1 damage, 8', () => {
    assert.equal(hit({ ...base, power: 40, atk: 52, def: 60, seb: true, score: -1 }).d5, 8);
    const h = hit({ ...base, power: 40, atk: 52, def: 60, seb: true, score: -1 });
    assert.deepEqual([h.d1, h.d2, h.d3], [13, 16, 10]);
  });
});

describe('hits to KO with Cinder Flick from Obsidrake at level 1', () => {
  const want = {
    vanekite: [19, 23, 5, 6], abacowl: [22, 27, 5, 6], rootrace: [14, 17, 8, 10], nimbridge: [11, 14, 10, 12], flowtter: [11, 14, 9, 11],
    forgelynx: [19, 23, 5, 6], pixifly: [28, 34, 4, 4], stratamole: [11, 13, 12, 14], pipeel: [17, 20, 7, 8], silksentry: [22, 27, 5, 6], lockadillo: [20, 24, 6, 7],
  };
  for (const [id, [lo, hi, fast, slow]] of Object.entries(want)) {
    it(id, () => {
      const r = run(`(() => {
        const p = battlePetById("${id}"), o = battlePetById("obsidrake"), me = battleStatsAt(o, 1), s = battleStatsAt(p, 1);
        const f = (roll) => battleHitSteps({ power: 40, atk: me.atk, def: s.def, level: 1, seb: true, score: battleTypeScoreVs("fire", p.elements), crit: false, roll, guard: false }).d7;
        return [f(85), f(100), s.maxHp];
      })()`);
      assert.deepEqual([r[0], r[1]], [lo, hi]);
      assert.deepEqual([Math.ceil(r[2] / r[1]), Math.ceil(r[2] / r[0])], [fast, slow]);
    });
  }
});

describe('no one-hit KO at level 1', () => {
  it('keeps the worst single action below the lowest max HP (invariant)', () => {
    const worst = run(`(() => {
      let max = 0, minHp = 1e9;
      const pets = BATTLE_PETS;
      for (const d of pets) minHp = Math.min(minHp, battleStatsAt(d, 1).maxHp);
      for (const a of pets) for (const d of pets) {
        if (a.id === d.id) continue;
        const as = battleStatsAt(a, 1), ds = battleStatsAt(d, 1);
        for (const m of a.moves) {
          const s = battleSkillById(m.skillId);
          if (s.kind !== 'attack' || m.unlockLevel > 4) continue;
          const powers = s.effect && s.effect.type === 'rally' ? [BATTLE_CONST.RALLY_MIN + BATTLE_CONST.RALLY_SPAN - 1] : [s.power];
          for (const power of powers) {
            let total = 0;
            for (let h = 0; h < s.hits; h++) {
              total += battleHitSteps({ power, atk: as.atk, def: ds.def, level: 1, seb: a.elements.includes(s.element), score: battleTypeScoreVs(s.element, d.elements), crit: true, roll: 100, guard: false }).d7;
            }
            if (total > max) max = total;
            if (total >= ds.maxHp) return { fail: a.id + ' -> ' + d.id + ' ' + s.id + ' ' + total + '/' + ds.maxHp };
          }
        }
      }
      return { max, minHp };
    })()`);
    assert.equal(worst.fail, undefined, worst.fail);
    assert.ok(worst.max < worst.minHp, worst.max + ' < ' + worst.minHp);
  });
  it('reaches exactly 100 against 108 in the extreme case', () => {
    const h = hit({ level: 1, power: 70, atk: 68, def: 52, seb: true, score: 1, crit: true, roll: 100, guard: false });
    assert.deepEqual([h.d1, h.d2, h.d3, h.d4, h.d5], [36, 45, 67, 100, 100]);
  });
});
