'use strict';

// ---------- duel engine: state, action checks and turn resolution (pure, no DOM, no storage) ----------
// Needs battle-data.js, battle-type.js, battle-damage.js. A duel is a plain object; side 0 is the player's pet, side 1 the opponent's.
// battleResolveTurn() takes one action per side and returns the events of that turn in order (text, animation and HP numbers for the page),
// so the page never recomputes anything. The draw order is fixed: AI choice (battle-ai.js), speed tie-break, then per action accuracy and per hit crit and roll.
// Actions: { type: 'skill', skillId } | { type: 'snack' } | { type: 'run' } (run is only for side 0).
// Results are from the player's side: win | loss | draw | fled.

function battleSideNew(pet, level, snacks) {
  const st = battleStatsAt(pet, level);
  return { pet, level, stats: st, hp: st.maxHp, energy: BATTLE_CONST.ENERGY_START, spdStage: 0, snacks, guard: false, guardUsed: false, guardLast: false };
}

// o: { playerPet, playerLevel, oppPet, oppLevel, seed }
function battleDuelNew(o) {
  return {
    rng: battleRngNew(o.seed), turn: 1, over: false, result: null, reason: '',
    sides: [battleSideNew(o.playerPet, o.playerLevel, BATTLE_CONST.SNACK_COUNT_PLAYER), battleSideNew(o.oppPet, o.oppLevel, BATTLE_CONST.SNACK_COUNT_AI)],
  };
}

// Skills the pet has unlocked at its level, in slot order.
function battleKnownSkills(side) {
  return side.pet.moves.filter((m) => m.unlockLevel <= side.level).map((m) => battleSkillById(m.skillId));
}

function battleSpdEff(side) {
  return side.spdStage > 0 ? Math.floor((side.stats.spd * 5) / 4) : side.spdStage < 0 ? Math.floor((side.stats.spd * 4) / 5) : side.stats.spd;
}

// Why an action cannot be chosen now ('' when it can).
function battleActionBlocked(duel, i, action) {
  const s = duel.sides[i];
  if (duel.over) return 'Duel is over';
  if (!action) return 'No action';
  if (action.type === 'run') return i === 0 ? '' : 'Cannot run';
  if (action.type === 'snack') return s.snacks <= 0 ? 'No Snacks left' : s.hp >= s.stats.maxHp ? 'HP is full' : '';
  if (action.type !== 'skill') return 'Unknown action';
  const sk = battleKnownSkills(s).find((k) => k.id === action.skillId);
  if (!sk) return 'Skill is locked';
  if (sk.energy > s.energy) return 'Not enough Energy';
  if (sk.effect && sk.effect.type === 'heal' && s.hp >= s.stats.maxHp) return 'HP is full';
  if (sk.effect && sk.effect.type === 'guard' && s.guardLast) return 'Needs a turn to reset';
  return '';
}

// Every choice a side has: [{ action, label, blocked }] with skills first, then Snack, then Run (side 0).
function battleActionList(duel, i) {
  const s = duel.sides[i], out = [];
  for (const sk of battleKnownSkills(s)) { const a = { type: 'skill', skillId: sk.id }; out.push({ action: a, label: sk.name, blocked: battleActionBlocked(duel, i, a) }); }
  const sn = { type: 'snack' }; out.push({ action: sn, label: 'Snack', blocked: battleActionBlocked(duel, i, sn) });
  if (i === 0) { const r = { type: 'run' }; out.push({ action: r, label: 'Run', blocked: '' }); }
  return out;
}

function battleBracket(action) {
  if (action.type === 'run') return 3;
  if (action.type === 'snack') return 2;
  return battleSkillById(action.skillId).priority === 1 ? 1 : 0;
}

function battleSnap(duel, e) {
  e.hp = [duel.sides[0].hp, duel.sides[1].hp];
  e.energy = [duel.sides[0].energy, duel.sides[1].energy];
  return e;
}

function battleHeal(side, amount) {
  const before = side.hp;
  side.hp = Math.min(side.stats.maxHp, side.hp + amount);
  return side.hp - before;
}

function battleUseAttack(duel, i, sk, ev) {
  const A = duel.sides[i], D = duel.sides[1 - i], C = BATTLE_CONST;
  const fx = sk.effect ? sk.effect.type : '';
  const power = fx === 'rally' ? battleRallyPower(A.hp, A.stats.maxHp) : sk.power;
  if (!battleDrawAccuracy(duel.rng, sk.accuracy)) { ev.push(battleSnap(duel, { t: 'miss', side: i, skillId: sk.id })); return; }
  const critChance = fx === 'critUp' ? sk.effect.value : C.CRIT_CHANCE16;
  const seb = A.pet.elements.includes(sk.element), score = battleTypeScoreVs(sk.element, D.pet.elements);
  let total = 0;
  for (let h = 0; h < sk.hits && D.hp > 0; h++) {
    const d = battleDrawHit(duel.rng, critChance);
    const steps = battleHitSteps({ power, atk: A.stats.atk, def: D.stats.def, level: A.level, seb, score, crit: d.crit, roll: d.roll, guard: D.guard });
    const dealt = Math.min(steps.d7, D.hp);
    D.hp -= dealt; total += dealt;
    ev.push(battleSnap(duel, { t: 'hit', side: i, target: 1 - i, skillId: sk.id, damage: dealt, crit: d.crit, score, hit: h, hits: sk.hits }));
  }
  if (fx === 'drain') {
    const got = battleHeal(A, Math.max(1, Math.floor((total * sk.effect.value) / 100)));
    ev.push(battleSnap(duel, { t: 'heal', side: i, amount: got, source: 'drain' }));
  } else if (fx === 'recoil') {
    const loss = Math.min(A.hp - 1, Math.max(1, Math.floor((total * sk.effect.value) / 100)));
    if (loss > 0) { A.hp -= loss; ev.push(battleSnap(duel, { t: 'recoil', side: i, amount: loss })); }
  } else if (fx === 'speedUp' && A.spdStage < 1) {
    A.spdStage += 1; ev.push(battleSnap(duel, { t: 'speed', side: i, stage: A.spdStage }));
  }
  if (D.hp > 0) {
    if (fx === 'energyDrain') {
      const was = D.energy; D.energy = Math.max(0, D.energy - sk.effect.value);
      ev.push(battleSnap(duel, { t: 'energyDrain', side: 1 - i, amount: was - D.energy }));
    } else if (fx === 'speedDown' && D.spdStage > -1) {
      D.spdStage -= 1; ev.push(battleSnap(duel, { t: 'speed', side: 1 - i, stage: D.spdStage }));
    }
  }
}

function battleExecute(duel, i, action, ev) {
  const S = duel.sides[i], C = BATTLE_CONST;
  if (action.type === 'snack') {
    S.snacks -= 1;
    const got = battleHeal(S, Math.max(1, Math.floor((S.stats.maxHp * C.SNACK_HEAL_PCT) / 100)));
    ev.push(battleSnap(duel, { t: 'snack', side: i, amount: got }));
    return;
  }
  let sk = battleSkillById(action.skillId);
  if (sk.energy > S.energy) {
    // Energy fell between choosing and acting (Root Trace): fall back to the pet's Light skill.
    const light = battleKnownSkills(S)[0];
    ev.push(battleSnap(duel, { t: 'swap', side: i, from: sk.id, to: light.id }));
    sk = light;
  }
  S.energy -= sk.energy;
  ev.push(battleSnap(duel, { t: 'use', side: i, skillId: sk.id }));
  const fx = sk.effect ? sk.effect.type : '';
  if (sk.kind === 'support') {
    if (fx === 'heal') {
      const got = battleHeal(S, Math.floor((S.stats.maxHp * sk.effect.value) / 100));
      ev.push(battleSnap(duel, { t: 'heal', side: i, amount: got, source: 'skill' }));
    } else if (fx === 'guard') {
      S.guard = true; S.guardUsed = true;
      ev.push(battleSnap(duel, { t: 'guard', side: i }));
    }
    return;
  }
  battleUseAttack(duel, i, sk, ev);
}

function battleFinish(duel, ev, result, reason) {
  duel.over = true; duel.result = result; duel.reason = reason;
  ev.push(battleSnap(duel, { t: 'end', result, reason }));
}

function battleCheckKo(duel, ev) {
  for (let i = 0; i < 2; i++) {
    if (duel.sides[i].hp <= 0) {
      ev.push(battleSnap(duel, { t: 'ko', side: i }));
      battleFinish(duel, ev, i === 1 ? 'win' : 'loss', 'ko');
      return true;
    }
  }
  return false;
}

// actions: [playerAction, opponentAction]. Returns the events in order; the duel object is updated in place.
function battleResolveTurn(duel, actions) {
  const ev = [];
  if (duel.over) return ev;
  for (let i = 0; i < 2; i++) { const why = battleActionBlocked(duel, i, actions[i]); if (why) throw new Error('invalid action for side ' + i + ': ' + why); }
  if (actions[0].type === 'run') {
    ev.push(battleSnap(duel, { t: 'run', side: 0 }));
    battleFinish(duel, ev, 'fled', 'run');
    return ev;
  }
  ev.push(battleSnap(duel, { t: 'turn', turn: duel.turn }));
  const b = [battleBracket(actions[0]), battleBracket(actions[1])];
  let order;
  if (b[0] !== b[1]) order = b[0] > b[1] ? [0, 1] : [1, 0];
  else if (b[0] === 2) order = [0, 1];
  else {
    const sp = [battleSpdEff(duel.sides[0]), battleSpdEff(duel.sides[1])];
    order = sp[0] !== sp[1] ? (sp[0] > sp[1] ? [0, 1] : [1, 0]) : battleRngInt(duel.rng, 2) === 0 ? [0, 1] : [1, 0];
  }
  for (const i of order) {
    battleExecute(duel, i, actions[i], ev);
    if (battleCheckKo(duel, ev)) return ev;
  }
  for (const s of duel.sides) {
    s.guard = false; s.guardLast = s.guardUsed; s.guardUsed = false;
    s.energy = Math.min(BATTLE_CONST.ENERGY_MAX, s.energy + BATTLE_CONST.ENERGY_REGEN);
  }
  ev.push(battleSnap(duel, { t: 'turnEnd', turn: duel.turn }));
  if (duel.turn >= BATTLE_CONST.TURN_LIMIT) {
    const r = duel.sides.map((s) => Math.floor((s.hp * 1000) / s.stats.maxHp));
    battleFinish(duel, ev, r[0] > r[1] ? 'win' : r[0] < r[1] ? 'loss' : 'draw', 'decision');
  } else duel.turn += 1;
  return ev;
}
