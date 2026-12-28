'use strict';

// ---------- stats per level, seeded random numbers and the damage steps of one hit (pure, integers only) ----------
// Needs battle-data.js. Every step is an integer floor; the order of the steps is fixed because the order of the floors changes results.

function battleLvFactor(level) { return BATTLE_CONST.LV_BASE + BATTLE_CONST.LV_STEP * level; }
function battleStat(base, level) { return Math.floor((base * battleLvFactor(level)) / 100); }
function battleMaxHp(baseHp, level) { return Math.floor((BATTLE_CONST.HP_SCALE * baseHp * battleLvFactor(level)) / 100); }

// Stats of a pet at a level: { maxHp, atk, def, spd }.
function battleStatsAt(pet, level) {
  const b = pet.baseStats;
  return { maxHp: battleMaxHp(b.hp, level), atk: battleStat(b.atk, level), def: battleStat(b.def, level), spd: battleStat(b.spd, level) };
}

// Seeded 32-bit generator (mulberry32). The state is a plain object so a duel can keep it and a test can replay it.
function battleRngNew(seed) { return { s: (Number(seed) >>> 0) }; }
function battleRngNext32(rng) {
  rng.s = (rng.s + 0x6D2B79F5) >>> 0;
  let t = rng.s;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return (t ^ (t >>> 14)) >>> 0;
}
// 0..n-1 (n >= 1). The modulo bias of a 32-bit value over a small n is far below anything a duel can notice.
function battleRngInt(rng, n) { return battleRngNext32(rng) % n; }

function battleMulFloor(x, frac) { return Math.floor((x * frac[0]) / frac[1]); }

// The steps D1..D7 for one hit with the random parts already decided.
// p: { power, atk, def, level (attacker), seb (skill element is one of the attacker's), score (-1/0/+1), crit, roll (85..100), guard }
function battleHitSteps(p) {
  const C = BATTLE_CONST;
  const d1 = Math.floor((p.power * p.atk * battleLvFactor(p.level)) / (p.def * C.DAMAGE_DIVISOR));
  const d2 = p.seb ? battleMulFloor(d1, C.SAME_ELEMENT_BONUS) : d1;
  const d3 = p.score === 0 ? d2 : battleMulFloor(d2, battleTypeMul(p.score));
  const d4 = p.crit ? battleMulFloor(d3, C.CRIT_MUL) : d3;
  const d5 = Math.floor((d4 * p.roll) / 100);
  const d6 = p.guard ? Math.floor((d5 * C.GUARD_PCT) / 100) : d5;
  const d7 = Math.max(1, d6);
  return { d1, d2, d3, d4, d5, d6, d7 };
}

// D4 and D5 draws for one hit, in that order.
function battleDrawHit(rng, critChance16) {
  const crit = battleRngInt(rng, 16) < critChance16;
  const roll = BATTLE_CONST.ROLL_MIN + battleRngInt(rng, BATTLE_CONST.ROLL_MAX - BATTLE_CONST.ROLL_MIN + 1);
  return { crit, roll };
}

// D0: true when the skill hits. Skills without accuracy (sure hit, support) never draw.
function battleDrawAccuracy(rng, accuracy) {
  if (accuracy === null || accuracy >= 100) return true;
  return battleRngInt(rng, 100) < accuracy;
}

function battleRallyPower(hp, maxHp) {
  return BATTLE_CONST.RALLY_MIN + Math.floor((BATTLE_CONST.RALLY_SPAN * (maxHp - hp)) / maxHp);
}
