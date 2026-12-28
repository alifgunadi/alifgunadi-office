'use strict';

// ---------- EXP, levels, unlocks and Rival Sync (pure) ----------
// Needs battle-data.js. EXP is cumulative; the level is always derived from it and never stored. The local-day key and the saved blob are
// in battle-store-logic.js.

function battleNeed(level) { return 4 * level * level + 6 * level; }                         // EXP from `level` to the next one
function battleTotal(level) { const n = level - 1; return (n * (n + 1) * (4 * n + 11)) / 3; } // EXP needed to reach `level`
function battleExpMax() { return battleTotal(BATTLE_CONST.LEVEL_CAP); }

function battleLevelOf(exp) {
  const e = Math.max(0, Math.floor(Number(exp) || 0));
  for (let l = BATTLE_CONST.LEVEL_CAP; l > 1; l--) if (e >= battleTotal(l)) return l;
  return 1;
}

const BATTLE_OUTCOME_PCT = Object.freeze({ win: BATTLE_CONST.EXP_WIN_PCT, loss: BATTLE_CONST.EXP_LOSS_PCT, draw: BATTLE_CONST.EXP_DRAW_PCT, fled: 0, interrupted: 0 });

// EXP one pet earns. outcome is from that pet's own point of view; n = which finished duel with this opponent it is today (1 = first, including this one).
function battleExpGain(ownLevel, oppLevel, outcome, n) {
  const C = BATTLE_CONST;
  const pct = BATTLE_OUTCOME_PCT[outcome];
  if (!pct) return 0;
  const d = oppLevel - ownLevel;
  const gapPct = d >= 0 ? 100 + C.GAP_BONUS_PER_LEVEL * Math.min(d, C.GAP_BONUS_MAX / C.GAP_BONUS_PER_LEVEL) : Math.max(0, 100 + C.GAP_PENALTY_PER_LEVEL * d);
  const raw = Math.floor((C.EXP_PER_OPP_LEVEL * oppLevel * gapPct) / 100);
  const byOutcome = Math.floor((raw * pct) / 100);
  const k = Math.max(1, Math.floor(Number(n) || 1)) - 1;
  return k > 40 ? 0 : Math.floor(byOutcome / Math.pow(2, k));
}

// Adds a gain: { exp, before, after, levelUps: [levels reached in order], unlocks: [{ level, skillId }] } (pet = static pet record, for the unlocks).
function battleApplyExp(exp, gain, pet) {
  const before = battleLevelOf(exp);
  const next = Math.min(battleExpMax(), Math.max(0, Math.floor(Number(exp) || 0)) + Math.max(0, Math.floor(gain)));
  const after = battleLevelOf(next);
  const levelUps = [], unlocks = [];
  for (let l = before + 1; l <= after; l++) {
    levelUps.push(l);
    if (pet) for (const m of pet.moves) if (m.unlockLevel === l) unlocks.push({ level: l, skillId: m.skillId });
  }
  return { exp: next, before, after, levelUps, unlocks, max: next >= battleExpMax() };
}

// Rival Sync: an agent's pet is lifted to (player level - SYNC_GAP) when it is lower. Returns the new EXP (never lower than the old one).
function battleRivalSync(agentExp, playerLevel) {
  const floorLevel = playerLevel - BATTLE_CONST.SYNC_GAP;
  if (floorLevel < 1 || battleLevelOf(agentExp) >= floorLevel) return agentExp;
  return battleTotal(floorLevel);
}
