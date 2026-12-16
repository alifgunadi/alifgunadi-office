'use strict';

// ---------- opponent choice for duels (pure) ----------
// Needs battle-engine.js. Draw order inside one choice: the guard draw (only when it applies), then the attack draw, then the random pick (only on a "careless" turn).

// Expected damage as an integer: power * type * same-element * accuracy, each fraction scaled to whole numbers (sixths, quarters, percent).
function battleAiScore(sk, self, foe, power) {
  const t6 = { 1: 9, 0: 6, '-1': 4 }[battleTypeScoreVs(sk.element, foe.pet.elements)];
  const s4 = self.pet.elements.includes(sk.element) ? 5 : 4;
  const acc = sk.accuracy === null ? 100 : sk.accuracy;
  return power * sk.hits * t6 * s4 * acc;
}

// Picks the opponent's action (side i) and always returns a valid one.
function battleAiChoose(duel, i) {
  const C = BATTLE_CONST, me = duel.sides[i], foe = duel.sides[1 - i];
  const skills = battleKnownSkills(me).filter((sk) => !battleActionBlocked(duel, i, { type: 'skill', skillId: sk.id }));
  const snackOk = !battleActionBlocked(duel, i, { type: 'snack' });
  const heal = skills.find((sk) => sk.effect && sk.effect.type === 'heal');
  if (me.hp * 100 <= C.AI_EMERGENCY_HP_PCT * me.stats.maxHp) {
    if (heal) return { type: 'skill', skillId: heal.id };
    if (snackOk) return { type: 'snack' };
  }
  const guard = skills.find((sk) => sk.effect && sk.effect.type === 'guard');
  if (guard && foe.energy >= 2 && battleRngInt(duel.rng, 100) < C.AI_GUARD_PCT) return { type: 'skill', skillId: guard.id };
  const attacks = skills.filter((sk) => sk.kind === 'attack' && sk.power > 0);
  const power = (sk) => (sk.effect && sk.effect.type === 'rally' ? battleRallyPower(me.hp, me.stats.maxHp) : sk.power);
  if (battleRngInt(duel.rng, 100) < C.AI_SMART_PCT) {
    let best = null, bestEv = -1;
    for (const sk of attacks) {
      const ev = battleAiScore(sk, me, foe, power(sk));
      if (ev > bestEv || (ev === bestEv && (sk.priority > best.priority || (sk.priority === best.priority && sk.energy < best.energy)))) { best = sk; bestEv = ev; }
    }
    return { type: 'skill', skillId: best.id };
  }
  return { type: 'skill', skillId: attacks[battleRngInt(duel.rng, attacks.length)].id };
}
