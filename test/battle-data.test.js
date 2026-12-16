'use strict';
// The static duel data (public/js/battle-data.js): twelve pets, 18 pool skills and 12 signatures, checked against the design numbers.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');
const Roles = require('../public/js/roles-shared.js');

const { run } = loadBattle(['battle-data.js']);
const J = JSON.stringify;

describe('roster data', () => {
  it('passes the structure validator for the desk ids', () => {
    assert.deepEqual(run(`battleValidateData(${J(Roles.ROLE_IDS)})`), []);
  });
  it('has twelve pets, one per desk id, and the player pet belongs to main', () => {
    assert.equal(run('BATTLE_PETS.length'), 12);
    assert.deepEqual(run('BATTLE_PETS.map((p) => p.ownerId).sort()'), Roles.ROLE_IDS.slice().sort());
    assert.equal(run('battlePetById(BATTLE_PLAYER_PET_ID).ownerId'), 'main');
    assert.equal(run('battlePetByOwner("lead-dba").name'), 'Stratamole');
    assert.equal(run('battlePetByOwner("guest:tamu")'), null);
  });
  it('gives every pet a base stat total of 240 and distinct names, stats, elements and signatures', () => {
    const pets = run('JSON.parse(JSON.stringify(BATTLE_PETS))');
    for (const p of pets) assert.equal(p.baseStats.hp + p.baseStats.atk + p.baseStats.def + p.baseStats.spd, 240, p.id);
    assert.equal(new Set(pets.map((p) => p.name)).size, 12);
    assert.equal(new Set(pets.map((p) => p.elements.slice().sort().join('+'))).size, 12);
    assert.equal(new Set(pets.map((p) => p.signatureId)).size, 12);
    assert.equal(new Set(pets.map((p) => Object.values(p.baseStats).sort((a, b) => a - b).join())).size, 12);
    assert.equal(new Set(pets.map((p) => p.baseStats.spd)).size, 12, 'level 1 speeds never tie');
  });
  it('keeps the roster inside the stat bounds the no-one-hit-KO proof needs', () => {
    for (const p of run('JSON.parse(JSON.stringify(BATTLE_PETS))')) {
      assert.ok(p.baseStats.hp >= 54 && p.baseStats.atk <= 68 && p.baseStats.def >= 52, p.id);
    }
  });
  it('unlocks light and signature at level 1, medium at 2 and heavy at 4', () => {
    for (const p of run('JSON.parse(JSON.stringify(BATTLE_PETS))')) assert.deepEqual(p.moves.map((m) => m.unlockLevel), [1, 1, 2, 4], p.id);
  });
  it('gives every pet a damaging 0 Energy skill at level 1', () => {
    for (const p of run('BATTLE_PETS.map((p) => battleSkillById(p.moves[0].skillId))')) { assert.equal(p.energy, 0); assert.equal(p.kind, 'attack'); }
  });
  it('uses the six elements, eleven sub-agent pets plus the player pet, and the right move lists', () => {
    assert.deepEqual(run('BATTLE_CONST.ELEMENT_ORDER'), ['water', 'fire', 'metal', 'nature', 'wind', 'earth']);
    assert.deepEqual(run('battlePetById("obsidrake").moves.map((m) => m.skillId)'), ['cinder-flick', 'magma-resolve', 'clay-slam', 'bedrock-slam']);
    assert.deepEqual(run('battlePetById("lockadillo").moves.map((m) => m.skillId)'), ['rivet-jab', 'lockdown', 'kiln-burst', 'anvil-drop']);
  });
});

describe('skill data', () => {
  const sk = (id) => run(`JSON.parse(JSON.stringify(battleSkillById(${J(id)})))`);
  it('has 30 skills: 18 pool skills and 12 signatures', () => {
    const all = run('Object.values(BATTLE_SKILLS).map((s) => ({ t: s.tier, id: s.id }))');
    assert.equal(all.length, 30);
    assert.equal(all.filter((s) => s.t === 'signature').length, 12);
  });
  it('gives the pool tiers the shared power, accuracy and Energy', () => {
    for (const [tier, power, acc, energy] of [['light', 40, 100, 0], ['medium', 55, 95, 1], ['heavy', 70, 85, 2]]) {
      const skills = run(`Object.values(BATTLE_SKILLS).filter((s) => s.tier === ${J(tier)})`);
      assert.equal(skills.length, 6);
      for (const s of skills) { assert.equal(s.power, power); assert.equal(s.accuracy, acc); assert.equal(s.energy, energy); assert.equal(s.kind, 'attack'); }
    }
    assert.equal(sk('clay-slam').element, 'earth');
    assert.equal(sk('monsoon-crash').element, 'water');
  });
  it('matches the signature table', () => {
    const want = {
      'magma-resolve': ['fire', 40, 95, 2, 0, 'rally'],
      'roadmap-gale': ['wind', 40, 100, 1, 1, 'priority'],
      'ledger-strike': ['metal', 60, null, 2, 0, 'sureHit'],
      'root-trace': ['nature', 50, 95, 2, 0, 'energyDrain'],
      'mist-bridge': ['water', 50, 95, 2, 0, 'drain'],
      'smooth-current': ['water', 50, 100, 2, 0, 'speedUp'],
      'hotfix-blaze': ['fire', 70, 90, 3, 0, 'recoil'],
      'pixel-flare': ['fire', 55, 95, 2, 0, 'critUp'],
      'backup-restore': ['earth', 0, null, 3, 0, 'heal'],
      'pipeline-barrage': ['metal', 35, 95, 2, 0, 'multiHit'],
      'test-web': ['nature', 45, 100, 1, 0, 'speedDown'],
      'lockdown': ['metal', 0, null, 1, 1, 'guard'],
    };
    for (const [id, [el, power, acc, energy, prio, type]] of Object.entries(want)) {
      const s = sk(id);
      assert.deepEqual([s.element, s.power, s.accuracy, s.energy, s.priority, s.effect.type], [el, power, acc, energy, prio, type], id);
      assert.equal(s.tier, 'signature');
    }
    assert.equal(sk('pipeline-barrage').hits, 2);
    assert.equal(sk('backup-restore').kind, 'support');
    assert.equal(sk('lockdown').kind, 'support');
  });
  it('uses every skill at least once and never exceeds 70 total power', () => {
    const used = new Set(run('BATTLE_PETS.flatMap((p) => p.moves.map((m) => m.skillId))'));
    for (const id of run('Object.keys(BATTLE_SKILLS)')) assert.ok(used.has(id), id);
    for (const s of run('Object.values(BATTLE_SKILLS)')) assert.ok(s.power * s.hits <= 70, s.id);
  });
  it('rejects unknown skill ids, even inherited property names', () => {
    assert.equal(run('battleSkillById("toString")'), null);
    assert.equal(run('battleSkillById("nope")'), null);
  });
});

describe('validator catches bad data', () => {
  it('reports an owner mismatch', () => {
    assert.ok(run('battleValidateData(["main", "someone"])').length > 0);
  });
});
