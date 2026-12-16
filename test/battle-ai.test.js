'use strict';
// Opponent choice: emergency heal, guard, smart and careless attack picks, determinism and validity.

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run, raw } = loadBattle(['battle-data.js', 'battle-type.js', 'battle-damage.js', 'battle-engine.js', 'battle-ai.js']);
const J = JSON.stringify;

function script(...vals) {
  raw('Q = ' + J(vals) + '; battleRngInt = function (r, n) { if (!Q.length) throw new Error("unexpected draw"); return Q.shift() % n; };');
}
function duel(oid, ol, pl) { raw(`D = battleDuelNew({ playerPet: battlePetById("obsidrake"), playerLevel: ${pl || 1}, oppPet: battlePetById("${oid}"), oppLevel: ${ol}, seed: 7 });`); }
const side = (i, props) => raw(Object.entries(props).map(([k, v]) => `D.sides[${i}].${k} = ${J(v)};`).join(''));
const choose = () => run('battleAiChoose(D, 1)');

beforeEach(() => { raw('if (typeof ORIGINAL_RNG_INT === "undefined") ORIGINAL_RNG_INT = battleRngInt; Q = []; battleRngInt = ORIGINAL_RNG_INT;'); });

describe('emergency', () => {
  it('uses the heal skill at 30% HP or less without drawing', () => {
    duel('stratamole', 1);
    side(1, { hp: 43 });
    script();
    assert.deepEqual(choose(), { type: 'skill', skillId: 'backup-restore' });
  });
  it('is not an emergency just above 30%', () => {
    duel('stratamole', 1);
    side(1, { hp: 44 });
    script(0);
    assert.equal(choose().skillId, 'pebble-toss');
  });
  it('uses a Snack when there is no heal skill, and none when the Snack is gone', () => {
    duel('rootrace', 1);
    side(1, { hp: 10 });
    script();
    assert.deepEqual(choose(), { type: 'snack' });
    side(1, { snacks: 0 });
    script(0);
    assert.equal(choose().type, 'skill');
  });
});

describe('guard', () => {
  it('guards on a draw under 30 when the player has 2 Energy or more', () => {
    duel('lockadillo', 1);
    script(29);
    assert.deepEqual(choose(), { type: 'skill', skillId: 'lockdown' });
  });
  it('attacks instead on a draw of 30 or more, and never draws when the player has less than 2 Energy', () => {
    duel('lockadillo', 1);
    script(30, 0);
    assert.deepEqual(choose(), { type: 'skill', skillId: 'rivet-jab' });
    side(0, { energy: 1 });
    script(0);
    assert.equal(choose().skillId, 'rivet-jab');
  });
  it('never guards twice in a row', () => {
    duel('lockadillo', 1);
    side(1, { guardLast: true });
    script(0);
    assert.equal(choose().skillId, 'rivet-jab');
  });
});

describe('attack choice', () => {
  it('on a smart turn picks the highest expected damage', () => {
    duel('forgelynx', 4);
    // Against Obsidrake (earth+fire): Furnace Roar (fire, weak, heavy) vs Cog Crunch (metal, weak) vs Cinder Flick vs Hotfix Blaze; compare with brute force.
    script(0);
    const pick = choose().skillId;
    const best = run(`(() => {
      const me = D.sides[1], foe = D.sides[0];
      let top = -1, ids = [];
      for (const sk of battleKnownSkills(me)) {
        if (battleActionBlocked(D, 1, { type: 'skill', skillId: sk.id }) || sk.kind !== 'attack') continue;
        const e = battleAiScore(sk, me, foe, sk.power);
        if (e > top) { top = e; ids = [sk.id]; } else if (e === top) ids.push(sk.id);
      }
      return ids;
    })()`);
    assert.ok(best.includes(pick), pick + ' not in ' + best);
  });
  it('prefers the Strong move for the same power', () => {
    duel('abacowl', 1);
    // Abacowl: Rivet Jab (metal vs earth+fire: Weak) and Ledger Strike (metal 60, sure hit). The signature wins on power; with 3 Energy left it is allowed (cost 2).
    script(0);
    assert.equal(choose().skillId, 'ledger-strike');
  });
  it('on a careless turn picks an attack by the second draw', () => {
    duel('forgelynx', 4);
    script(99, 0);
    const first = choose().skillId;
    duel('forgelynx', 4);
    script(99, 3);
    const other = choose().skillId;
    assert.notEqual(first, other);
  });
  it('breaks a tie by priority, then lower Energy, then slot order', () => {
    duel('vanekite', 1);
    // Roadmap Gale (40, priority 1, Energy 1) equals Breeze Cut (40, Energy 0) in power, type and accuracy: priority wins.
    side(0, { energy: 0 });
    script(0);
    assert.equal(choose().skillId, 'roadmap-gale');
  });
  it('is deterministic for a seed', () => {
    const go = () => { duel('pixifly', 4); script(10, 5); return choose(); };
    assert.deepEqual(go(), go());
  });
});

describe('validity', () => {
  it('always returns an action that passes the check, in every pet, level and state', () => {
    let n = 0;
    run('BATTLE_PETS.map((p) => p.id)').forEach((id) => {
      for (const lv of [1, 2, 4, 15]) for (const hpPct of [100, 60, 30, 5]) for (const snacks of [0, 1]) for (const energy of [0, 1, 3, 5]) for (const gl of [false, true]) {
        raw('Q = []; battleRngInt = ORIGINAL_RNG_INT;');
        duel(id, lv, lv);
        raw(`D.sides[1].hp = Math.max(1, Math.floor(D.sides[1].stats.maxHp * ${hpPct} / 100)); D.sides[1].snacks = ${snacks}; D.sides[1].energy = ${energy}; D.sides[1].guardLast = ${gl};`);
        for (let k = 0; k < 6; k++) {
          const a = choose();
          assert.equal(run(`battleActionBlocked(D, 1, ${J(a)})`), '', id + ' ' + lv + ' ' + hpPct + ' ' + J(a));
          n++;
        }
      }
    });
    assert.ok(n > 5000);
  });
});
