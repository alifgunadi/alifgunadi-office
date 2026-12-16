'use strict';
// Duel engine: order of actions, Energy, the twelve effects, Snack, Run, KO and Decision. Random draws are scripted so the numbers are exact.

const { describe, it, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run, raw } = loadBattle(['battle-data.js', 'battle-type.js', 'battle-damage.js', 'battle-engine.js', 'battle-ai.js']);
const J = JSON.stringify;
const NO_CRIT = 15, ROLL100 = 15, ROLL85 = 0;

// Scripted draws: every battleRngInt takes the next value (modulo n); an empty queue throws, so an unexpected draw fails the test.
function script(...vals) {
  raw('Q = ' + J(vals) + '; battleRngInt = function (r, n) { if (!Q.length) throw new Error("unexpected draw"); return Q.shift() % n; };');
}
const left = () => run('Q.length');
function reset() { raw('Q = []; battleRngInt = ORIGINAL_RNG_INT;'); }
function duel(pid, pl, oid, ol) { raw(`D = battleDuelNew({ playerPet: battlePetById("${pid}"), playerLevel: ${pl}, oppPet: battlePetById("${oid}"), oppLevel: ${ol}, seed: 42 });`); }
const side = (i, props) => raw(Object.entries(props).map(([k, v]) => `D.sides[${i}].${k} = ${J(v)};`).join(''));
const skill = (id) => ({ type: 'skill', skillId: id });
const turn = (a, b) => run(`battleResolveTurn(D, [${J(a)}, ${J(b)}])`);
const types = (ev) => ev.map((e) => e.t);
const S = (i, k) => run(`D.sides[${i}].${k}`);

beforeEach(() => { raw('if (typeof ORIGINAL_RNG_INT === "undefined") ORIGINAL_RNG_INT = battleRngInt;'); reset(); });

describe('turn order', () => {
  it('lets the faster pet act first and lists the events in order', () => {
    duel('obsidrake', 1, 'vanekite', 1);
    script(NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    const ev = turn(skill('cinder-flick'), skill('breeze-cut'));
    assert.deepEqual(types(ev), ['turn', 'use', 'hit', 'use', 'hit', 'turnEnd']);
    assert.equal(ev[1].side, 1);
    assert.equal(ev[2].damage, 22);
    assert.equal(ev[4].damage, 19);
    assert.deepEqual(ev[4].hp, [102, 93]);
    assert.deepEqual([S(0, 'energy'), S(1, 'energy')], [4, 4]);
    assert.equal(run('D.turn'), 2);
    assert.equal(left(), 0);
  });
  it('breaks a speed tie with one draw: 0 means the player first', () => {
    duel('obsidrake', 1, 'obsidrake', 1);
    script(0, NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    assert.equal(turn(skill('cinder-flick'), skill('cinder-flick'))[1].side, 0);
    duel('obsidrake', 1, 'obsidrake', 1);
    script(1, NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    assert.equal(turn(skill('cinder-flick'), skill('cinder-flick'))[1].side, 1);
  });
  it('does not draw a tie-break when speeds differ', () => {
    duel('obsidrake', 1, 'vanekite', 1);
    script(NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    turn(skill('cinder-flick'), skill('breeze-cut'));
    assert.equal(left(), 0);
  });
  it('changes the speed with the stage: +1 is 5/4, -1 is 4/5', () => {
    duel('obsidrake', 1, 'obsidrake', 1);
    side(0, { spdStage: 1 }); assert.equal(run('battleSpdEff(D.sides[0])'), 70);
    side(0, { spdStage: -1 }); assert.equal(run('battleSpdEff(D.sides[0])'), 44);
    side(0, { spdStage: 0 }); assert.equal(run('battleSpdEff(D.sides[0])'), 56);
  });
  it('puts a priority skill before a faster normal skill', () => {
    duel('obsidrake', 1, 'vanekite', 1);
    side(0, { spdStage: 1, stats: { maxHp: 124, atk: 62, def: 60, spd: 200 } });
    script(NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    const ev = turn(skill('cinder-flick'), skill('roadmap-gale'));
    assert.equal(ev[1].side, 1);
    assert.equal(ev[1].skillId, 'roadmap-gale');
  });
  it('plays a Snack before any skill, the player first', () => {
    duel('obsidrake', 1, 'vanekite', 1);
    side(0, { hp: 50 });
    script(NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    const ev = turn({ type: 'snack' }, skill('breeze-cut'));
    assert.equal(ev[1].t, 'snack');
    assert.equal(ev[1].amount, 43);
    assert.equal(ev[1].hp[0], 93);
    assert.equal(S(0, 'snacks'), 1);
  });
});

describe('Energy and action checks', () => {
  it('starts at 3, gains 1 per turn up to 5, and blocks what cannot be paid', () => {
    duel('obsidrake', 4, 'vanekite', 4);
    assert.equal(run('battleActionBlocked(D, 0, { type: "skill", skillId: "bedrock-slam" })'), '');
    side(0, { energy: 1 });
    assert.equal(run('battleActionBlocked(D, 0, { type: "skill", skillId: "bedrock-slam" })'), 'Not enough Energy');
    assert.equal(run('battleActionBlocked(D, 0, { type: "skill", skillId: "cinder-flick" })'), '');
    side(0, { energy: 5 });
    script(NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    turn(skill('cinder-flick'), skill('breeze-cut'));
    assert.equal(S(0, 'energy'), 5);
  });
  it('locks skills above the level and rejects unknown actions', () => {
    duel('obsidrake', 1, 'vanekite', 1);
    assert.equal(run('battleActionBlocked(D, 0, { type: "skill", skillId: "clay-slam" })'), 'Skill is locked');
    assert.equal(run('battleActionBlocked(D, 0, { type: "skill", skillId: "nope" })'), 'Skill is locked');
    assert.equal(run('battleActionBlocked(D, 1, { type: "run" })'), 'Cannot run');
    assert.equal(run('battleActionBlocked(D, 0, { type: "snack" })'), 'HP is full');
    side(0, { hp: 10, snacks: 0 });
    assert.equal(run('battleActionBlocked(D, 0, { type: "snack" })'), 'No Snacks left');
    assert.throws(() => turn({ type: 'snack' }, skill('breeze-cut')), /invalid action/);
  });
  it('swaps to the Light skill when Energy fell before the action ran', () => {
    duel('obsidrake', 4, 'rootrace', 4);
    side(0, { stats: { maxHp: 300, atk: 80, def: 80, spd: 1 } });
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('bedrock-slam'), skill('root-trace'));
    assert.deepEqual(types(ev).slice(0, 5), ['turn', 'use', 'hit', 'energyDrain', 'swap']);
    assert.equal(ev[4].from, 'bedrock-slam'); assert.equal(ev[4].to, 'cinder-flick');
    assert.equal(ev[5].skillId, 'cinder-flick');
    assert.equal(S(0, 'energy'), 2);
  });
  it('spends Energy even when the skill misses and does not apply effects', () => {
    duel('obsidrake', 1, 'rootrace', 1);
    side(0, { stats: { maxHp: 124, atk: 62, def: 60, spd: 1 } });
    script(99, NO_CRIT, ROLL85);
    const ev = turn(skill('cinder-flick'), skill('root-trace'));
    assert.equal(ev[2].t, 'miss');
    assert.equal(S(1, 'energy'), 2);
    assert.equal(S(0, 'energy'), 4);
  });
});

describe('effects', () => {
  it('rally: power rises as HP falls', () => {
    assert.equal(run('battleRallyPower(124, 124)'), 40);
    assert.equal(run('battleRallyPower(1, 124)'), 69);
    duel('obsidrake', 1, 'vanekite', 1);
    side(0, { hp: 50 });
    side(1, { stats: { maxHp: 112, atk: 1, def: 52, spd: 1 } });
    script(0, NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    const ev = turn(skill('magma-resolve'), skill('breeze-cut'));
    const hit = ev.find((e) => e.t === 'hit' && e.side === 0);
    assert.equal(hit.damage, 28);
  });
  it('sureHit: no accuracy draw', () => {
    duel('abacowl', 1, 'obsidrake', 1);
    side(0, { stats: { maxHp: 116, atk: 60, def: 64, spd: 99 } });
    script(NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('ledger-strike'), skill('cinder-flick'));
    assert.equal(ev.filter((e) => e.t === 'miss').length, 0);
    assert.equal(left(), 0);
  });
  it('energyDrain: takes 2 Energy from the target, never below 0', () => {
    duel('obsidrake', 1, 'rootrace', 1);
    side(1, { stats: { maxHp: 136, atk: 54, def: 70, spd: 99 } });
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('cinder-flick'), skill('root-trace'));
    assert.equal(ev.find((e) => e.t === 'energyDrain').amount, 2);
    side(0, { energy: 1 });
    duel('obsidrake', 1, 'rootrace', 1);
    side(0, { energy: 1 }); side(1, { stats: { maxHp: 136, atk: 54, def: 70, spd: 99 } });
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    assert.equal(turn(skill('cinder-flick'), skill('root-trace')).find((e) => e.t === 'energyDrain').amount, 1);
  });
  it('drain: heals half of the damage dealt, at least 1, up to max HP', () => {
    duel('obsidrake', 1, 'nimbridge', 1);
    side(1, { hp: 50 });
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('cinder-flick'), skill('mist-bridge'));
    assert.equal(ev.find((e) => e.t === 'hit' && e.side === 1).damage, 23);
    const heal = ev.find((e) => e.t === 'heal');
    assert.equal(heal.amount, 11); assert.equal(heal.hp[1], 61);
    duel('obsidrake', 1, 'nimbridge', 1);
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const full = turn(skill('cinder-flick'), skill('mist-bridge'));
    assert.ok(full.find((e) => e.t === 'heal').hp[1] <= 132);
  });
  it('speedUp: +1 stage, never beyond +1', () => {
    duel('obsidrake', 1, 'flowtter', 1);
    side(1, { stats: { maxHp: 120, atk: 56, def: 56, spd: 99 } });
    script(NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('cinder-flick'), skill('smooth-current'));
    assert.equal(ev.find((e) => e.t === 'speed').stage, 1);
    assert.equal(S(1, 'spdStage'), 1);
    script(NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const again = turn(skill('cinder-flick'), skill('smooth-current'));
    assert.equal(again.filter((e) => e.t === 'speed').length, 0);
    assert.equal(S(1, 'spdStage'), 1);
  });
  it('recoil: 25% of the damage, at least 1, never below 1 HP', () => {
    duel('obsidrake', 1, 'forgelynx', 1);
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('cinder-flick'), skill('hotfix-blaze'));
    assert.equal(ev.find((e) => e.t === 'hit' && e.side === 1).damage, 25);
    assert.equal(ev.find((e) => e.t === 'recoil').amount, 6);
    duel('obsidrake', 1, 'forgelynx', 1);
    side(1, { hp: 3 });
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const lone = turn(skill('cinder-flick'), skill('hotfix-blaze'));
    assert.equal(lone.find((e) => e.t === 'recoil').amount, 2);
    assert.equal(lone.find((e) => e.t === 'recoil').hp[1], 1);
  });
  it('critUp: crit chance 4 in 16 for that skill only', () => {
    duel('obsidrake', 1, 'pixifly', 1);
    script(0, 3, ROLL85, 3, ROLL85);
    const ev = turn(skill('cinder-flick'), skill('pixel-flare'));
    assert.equal(ev.find((e) => e.t === 'hit' && e.side === 1).crit, true);
    assert.equal(ev.find((e) => e.t === 'hit' && e.side === 0).crit, false);
  });
  it('heal: 40% of max HP, blocked at full HP', () => {
    duel('stratamole', 1, 'obsidrake', 1);
    assert.equal(run('battleActionBlocked(D, 0, { type: "skill", skillId: "backup-restore" })'), 'HP is full');
    side(0, { hp: 10, stats: { maxHp: 144, atk: 60, def: 62, spd: 99 } });
    script(NO_CRIT, ROLL85);
    const ev = turn(skill('backup-restore'), skill('cinder-flick'));
    const heal = ev.find((e) => e.t === 'heal');
    assert.equal(heal.amount, 57); assert.equal(heal.source, 'skill');
  });
  it('multiHit: two hits with a crit and roll each, the second cancelled by a KO', () => {
    duel('obsidrake', 1, 'pipeel', 1);
    side(1, { stats: { maxHp: 124, atk: 64, def: 60, spd: 99 } });
    script(0, NO_CRIT, ROLL100, NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const ev = turn(skill('cinder-flick'), skill('pipeline-barrage'));
    assert.equal(ev.filter((e) => e.t === 'hit' && e.side === 1).length, 2);
    duel('obsidrake', 1, 'pipeel', 1);
    side(0, { hp: 1 }); side(1, { stats: { maxHp: 124, atk: 64, def: 60, spd: 99 } });
    script(0, NO_CRIT, ROLL100);
    const ko = turn(skill('cinder-flick'), skill('pipeline-barrage'));
    assert.equal(ko.filter((e) => e.t === 'hit').length, 1);
    assert.equal(run('D.result'), 'loss');
  });
  it('speedDown: -1 stage on the target, never below -1', () => {
    duel('obsidrake', 1, 'silksentry', 1);
    side(1, { stats: { maxHp: 116, atk: 54, def: 66, spd: 99 } });
    script(NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    turn(skill('cinder-flick'), skill('test-web'));
    assert.equal(S(0, 'spdStage'), -1);
    script(NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    turn(skill('cinder-flick'), skill('test-web'));
    assert.equal(S(0, 'spdStage'), -1);
  });
  it('guard: halves damage this turn, cannot be used two turns in a row, then works again', () => {
    duel('obsidrake', 1, 'lockadillo', 1);
    script(NO_CRIT, ROLL100);
    const ev = turn(skill('cinder-flick'), skill('lockdown'));
    assert.deepEqual(types(ev).slice(1, 3), ['use', 'guard']);
    assert.equal(ev.find((e) => e.t === 'hit').damage, 12);
    assert.equal(run('battleActionBlocked(D, 1, { type: "skill", skillId: "lockdown" })'), 'Needs a turn to reset');
    assert.equal(S(1, 'guard'), false);
    script(NO_CRIT, ROLL100, NO_CRIT, ROLL100);
    const next = turn(skill('cinder-flick'), skill('rivet-jab'));
    assert.equal(next.find((e) => e.t === 'hit' && e.side === 0).damage, 24);
    assert.equal(run('battleActionBlocked(D, 1, { type: "skill", skillId: "lockdown" })'), '');
  });
});

describe('Run, KO and Decision', () => {
  it('Run ends the duel as fled before the opponent acts', () => {
    duel('obsidrake', 1, 'vanekite', 1);
    const ev = turn({ type: 'run' }, skill('breeze-cut'));
    assert.deepEqual(types(ev), ['run', 'end']);
    assert.equal(run('D.result'), 'fled');
    assert.deepEqual(turn(skill('cinder-flick'), skill('breeze-cut')), []);
  });
  it('a KO ends the duel at once and cancels the other action', () => {
    duel('obsidrake', 1, 'pipeel', 1);
    side(1, { hp: 1 });
    script(NO_CRIT, ROLL85);
    const ev = turn(skill('cinder-flick'), skill('ripple-tap'));
    assert.deepEqual(types(ev), ['turn', 'use', 'hit', 'ko', 'end']);
    assert.equal(run('D.result'), 'win');
    assert.equal(S(1, 'hp'), 0);
  });
  it('decides on the HP ratio after turn 30, and a tie is a draw', () => {
    duel('obsidrake', 1, 'obsidrake', 1);
    run('D.turn = 30');
    script(0, NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    turn(skill('cinder-flick'), skill('cinder-flick'));
    assert.equal(run('D.result'), 'draw'); assert.equal(run('D.reason'), 'decision');
    duel('obsidrake', 1, 'obsidrake', 1);
    run('D.turn = 30');
    side(1, { hp: 80 });
    script(0, NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    turn(skill('cinder-flick'), skill('cinder-flick'));
    assert.equal(run('D.result'), 'win');
    duel('obsidrake', 1, 'obsidrake', 1);
    run('D.turn = 30');
    side(0, { hp: 80 });
    script(0, NO_CRIT, ROLL85, NO_CRIT, ROLL85);
    turn(skill('cinder-flick'), skill('cinder-flick'));
    assert.equal(run('D.result'), 'loss');
  });
  it('lists the actions with the reasons they are blocked', () => {
    duel('obsidrake', 4, 'vanekite', 4);
    side(0, { energy: 1 });
    const list = run('battleActionList(D, 0)');
    assert.deepEqual(list.map((a) => a.label), ['Cinder Flick', 'Magma Resolve', 'Clay Slam', 'Bedrock Slam', 'Snack', 'Run']);
    assert.equal(list[1].blocked, 'Not enough Energy');
    assert.equal(list[4].blocked, 'HP is full');
    assert.equal(run('battleActionList(D, 1)').some((a) => a.label === 'Run'), false);
  });
});

describe('whole duels', () => {
  it('replays identically from the same seed and always terminates inside the turn limit', () => {
    const play = (seed, pid, oid, lv) => run(`(() => {
      const d = battleDuelNew({ playerPet: battlePetById("${pid}"), playerLevel: ${lv}, oppPet: battlePetById("${oid}"), oppLevel: ${lv}, seed: ${seed} });
      const pr = battleRngNew(${seed} + 1), log = [];
      while (!d.over) {
        const opts = battleActionList(d, 0).filter((a) => !a.blocked && a.action.type !== 'run');
        const mine = opts[battleRngInt(pr, opts.length)].action;
        const ev = battleResolveTurn(d, [mine, battleAiChoose(d, 1)]);
        log.push(ev.length);
        for (const s of d.sides) if (s.hp < 0 || s.hp > s.stats.maxHp || s.energy < 0 || s.energy > 5) throw new Error('bad state');
        if (d.sides[0].hp <= 0 && d.sides[1].hp <= 0) throw new Error('double KO');
        if (d.turn > 31) throw new Error('too long');
      }
      return { result: d.result, turn: d.turn, hp: d.sides.map((s) => s.hp), log };
    })()`);
    const pets = run('BATTLE_PETS.map((p) => p.id)');
    let n = 0;
    for (let i = 0; i < 40; i++) {
      const p = pets[i % 12], o = pets[(i * 5 + 3) % 12], lv = [1, 2, 4, 10, 30][i % 5];
      assert.deepEqual(play(i, p, o, lv), play(i, p, o, lv));
      n++;
    }
    assert.equal(n, 40);
  });
});
