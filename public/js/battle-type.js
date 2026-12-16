'use strict';

// ---------- element chart for duels (pure) ----------
// Six elements on a wheel. An element is strong against the next two on the wheel and weak against the two before it; the one opposite and itself are
// normal. Needs battle-data.js (BATTLE_CONST). A hit on a dual-element pet adds the scores of both elements and clamps the sum to -1..+1.

function battleElementIndex(el) { return BATTLE_CONST.ELEMENT_ORDER.indexOf(el); }

// +1 strong, 0 normal, -1 weak: how skill element `atk` does against one defending element.
function battleTypeScore(atk, def) {
  const a = battleElementIndex(atk), d = battleElementIndex(def);
  if (a < 0 || d < 0) return 0;
  const diff = (((d - a) % 6) + 6) % 6;
  return diff === 1 || diff === 2 ? 1 : diff === 4 || diff === 5 ? -1 : 0;
}

// Score of a skill element against a pet's element list, clamped.
function battleTypeScoreVs(atk, defElements) {
  let s = 0;
  for (const d of defElements) s += battleTypeScore(atk, d);
  const c = BATTLE_CONST.TYPE_SCORE_CLAMP;
  return Math.max(-c, Math.min(c, s));
}

// Multiplier as [numerator, denominator]: only 3/2, 1 or 2/3 can come out.
function battleTypeMul(score) {
  return score > 0 ? BATTLE_CONST.TYPE_STRONG : score < 0 ? BATTLE_CONST.TYPE_WEAK : [1, 1];
}

function battleTypeLabel(score) { return score > 0 ? 'Strong' : score < 0 ? 'Weak' : 'Normal'; }
