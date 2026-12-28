'use strict';

// ---------- duel data: tuning constants, elements, skills and the twelve pets (pure, no DOM, no storage) ----------
// Everything here is static. The rules that use it live in battle-type.js, battle-damage.js, battle-exp.js, battle-engine.js and battle-ai.js,
// the saved progress in battle-store-logic.js. Stats: hp, atk, def, spd; every pet has the same total (BST). Level 1 stats equal the base stats and
// max HP is HP_SCALE times the base HP. All the tuning numbers sit in BATTLE_CONST so a balance change touches one place.

const BATTLE_CONST = Object.freeze({
  ELEMENT_ORDER: Object.freeze(['water', 'fire', 'metal', 'nature', 'wind', 'earth']),
  TYPE_STRONG: [3, 2],          // [numerator, denominator]
  TYPE_WEAK: [2, 3],
  TYPE_SCORE_CLAMP: 1,
  SAME_ELEMENT_BONUS: [5, 4],
  CRIT_CHANCE16: 1,             // out of 16
  CRIT_UP_CHANCE16: 4,
  CRIT_MUL: [3, 2],
  ROLL_MIN: 85,
  ROLL_MAX: 100,
  DAMAGE_DIVISOR: 250,
  HP_SCALE: 2,
  LV_BASE: 90,
  LV_STEP: 10,
  BST: 240,
  STAT_MIN_HP: 54,              // roster bounds that the "no one-hit KO at level 1" proof relies on
  STAT_MAX_ATK: 68,
  STAT_MIN_DEF: 52,
  POWER_LIGHT: 40,
  POWER_MEDIUM: 55,
  POWER_HEAVY: 70,
  ACC_LIGHT: 100,
  ACC_MEDIUM: 95,
  ACC_HEAVY: 85,
  ENERGY_START: 3,
  ENERGY_MAX: 5,
  ENERGY_REGEN: 1,
  SNACK_HEAL_PCT: 35,
  SNACK_COUNT_PLAYER: 2,
  SNACK_COUNT_AI: 1,
  HEAL_PCT: 40,
  DRAIN_PCT: 50,
  RECOIL_PCT: 25,
  GUARD_PCT: 50,
  ENERGY_DRAIN: 2,
  RALLY_MIN: 40,
  RALLY_SPAN: 30,
  TURN_LIMIT: 30,
  LEVEL_CAP: 30,
  EXP_PER_OPP_LEVEL: 10,
  GAP_BONUS_PER_LEVEL: 10,
  GAP_BONUS_MAX: 50,
  GAP_PENALTY_PER_LEVEL: 20,
  EXP_WIN_PCT: 100,
  EXP_LOSS_PCT: 25,
  EXP_DRAW_PCT: 25,
  SYNC_GAP: 1,
  BATTLE_COOLDOWN_MS: 120000,
  AI_SMART_PCT: 70,
  AI_GUARD_PCT: 30,
  AI_EMERGENCY_HP_PCT: 30,
  UNLOCK_MEDIUM: 2,
  UNLOCK_HEAVY: 4,
});

const BATTLE_ELEMENT_LABELS = Object.freeze({ water: 'Water', fire: 'Fire', metal: 'Metal', nature: 'Nature', wind: 'Wind', earth: 'Earth' });

// Shared pool: one skill per element and tier. Names and ids in the order of ELEMENT_ORDER.
const BATTLE_POOL_NAMES = Object.freeze({
  light: ['Ripple Tap', 'Cinder Flick', 'Rivet Jab', 'Thorn Tap', 'Breeze Cut', 'Pebble Toss'],
  medium: ['Tide Rush', 'Kiln Burst', 'Cog Crunch', 'Spore Volley', 'Crosswind Slash', 'Clay Slam'],
  heavy: ['Monsoon Crash', 'Furnace Roar', 'Anvil Drop', 'Canopy Crush', 'Cyclone Dive', 'Bedrock Slam'],
});
const BATTLE_TIER_RULES = Object.freeze({
  light: { power: BATTLE_CONST.POWER_LIGHT, accuracy: BATTLE_CONST.ACC_LIGHT, energy: 0 },
  medium: { power: BATTLE_CONST.POWER_MEDIUM, accuracy: BATTLE_CONST.ACC_MEDIUM, energy: 1 },
  heavy: { power: BATTLE_CONST.POWER_HEAVY, accuracy: BATTLE_CONST.ACC_HEAVY, energy: 2 },
});

function battleSlug(name) { return name.toLowerCase().replace(/ /g, '-'); }

function battleBuildSkills() {
  const out = {};
  for (const tier of ['light', 'medium', 'heavy']) {
    BATTLE_CONST.ELEMENT_ORDER.forEach((element, i) => {
      const name = BATTLE_POOL_NAMES[tier][i], rule = BATTLE_TIER_RULES[tier];
      out[battleSlug(name)] = { id: battleSlug(name), name, element, tier, kind: 'attack', power: rule.power, hits: 1, accuracy: rule.accuracy, energy: rule.energy, priority: 0, effect: null };
    });
  }
  // Signatures: one exclusive skill per pet. power is per hit; for rally it is the base (the real power is computed when the skill is used).
  const sig = (name, element, power, accuracy, energy, priority, effect, extra) => {
    const id = battleSlug(name);
    out[id] = Object.assign({ id, name, element, tier: 'signature', kind: 'attack', power, hits: 1, accuracy, energy, priority, effect }, extra || {});
  };
  sig('Magma Resolve', 'fire', 40, 95, 2, 0, { type: 'rally', value: null });
  sig('Roadmap Gale', 'wind', 40, 100, 1, 1, { type: 'priority', value: null });
  sig('Ledger Strike', 'metal', 60, null, 2, 0, { type: 'sureHit', value: null });
  sig('Root Trace', 'nature', 50, 95, 2, 0, { type: 'energyDrain', value: BATTLE_CONST.ENERGY_DRAIN });
  sig('Mist Bridge', 'water', 50, 95, 2, 0, { type: 'drain', value: BATTLE_CONST.DRAIN_PCT });
  sig('Smooth Current', 'water', 50, 100, 2, 0, { type: 'speedUp', value: 1 });
  sig('Hotfix Blaze', 'fire', 70, 90, 3, 0, { type: 'recoil', value: BATTLE_CONST.RECOIL_PCT });
  sig('Pixel Flare', 'fire', 55, 95, 2, 0, { type: 'critUp', value: BATTLE_CONST.CRIT_UP_CHANCE16 });
  sig('Backup Restore', 'earth', 0, null, 3, 0, { type: 'heal', value: BATTLE_CONST.HEAL_PCT }, { kind: 'support' });
  sig('Pipeline Barrage', 'metal', 35, 95, 2, 0, { type: 'multiHit', value: 2 }, { hits: 2 });
  sig('Test Web', 'nature', 45, 100, 1, 0, { type: 'speedDown', value: 1 });
  sig('Lockdown', 'metal', 0, null, 1, 1, { type: 'guard', value: BATTLE_CONST.GUARD_PCT }, { kind: 'support' });
  return out;
}
const BATTLE_SKILLS = Object.freeze(battleBuildSkills());

// moves: [light, signature, medium, heavy] skill ids; unlock levels follow UNLOCK_* (light and signature at 1).
function battlePet(id, ownerId, name, elements, hp, atk, def, spd, moves, theme) {
  const unlock = [1, 1, BATTLE_CONST.UNLOCK_MEDIUM, BATTLE_CONST.UNLOCK_HEAVY];
  return {
    id, ownerId, name, elements, baseStats: { hp, atk, def, spd }, theme,
    moves: moves.map((skillId, i) => ({ skillId, unlockLevel: unlock[i] })),
    signatureId: moves[1],
  };
}
const BATTLE_PETS = Object.freeze([
  battlePet('obsidrake', 'main', 'Obsidrake', ['earth', 'fire'], 62, 62, 60, 56, ['cinder-flick', 'magma-resolve', 'clay-slam', 'bedrock-slam'], 'Obsidian dragon that hits harder when cornered'),
  battlePet('vanekite', 'product-manager', 'Vanekite', ['wind'], 56, 58, 52, 74, ['breeze-cut', 'roadmap-gale', 'tide-rush', 'cyclone-dive'], 'Crested swallow that points the way'),
  battlePet('abacowl', 'lead-business-analyst', 'Abacowl', ['metal', 'wind'], 58, 60, 64, 58, ['rivet-jab', 'ledger-strike', 'crosswind-slash', 'cyclone-dive'], 'Mechanical owl with bead feathers'),
  battlePet('rootrace', 'lead-system-analyst', 'Rootrace', ['nature', 'earth'], 68, 54, 70, 48, ['thorn-tap', 'root-trace', 'clay-slam', 'canopy-crush'], 'Bark-scaled pangolin with a root tail'),
  battlePet('nimbridge', 'lead-solution-engineer', 'Nimbridge', ['wind', 'water'], 66, 58, 56, 60, ['breeze-cut', 'mist-bridge', 'crosswind-slash', 'monsoon-crash'], 'Cloud heron that spans mist bridges'),
  battlePet('flowtter', 'lead-ux', 'Flowtter', ['water'], 60, 56, 56, 68, ['ripple-tap', 'smooth-current', 'clay-slam', 'monsoon-crash'], 'River otter that finds the smoothest path'),
  battlePet('forgelynx', 'lead-software-engineer', 'Forgelynx', ['fire'], 56, 68, 52, 64, ['cinder-flick', 'hotfix-blaze', 'cog-crunch', 'furnace-roar'], 'Ember-tufted lynx from the code forge'),
  battlePet('pixifly', 'lead-ui', 'Pixifly', ['fire', 'nature'], 54, 62, 52, 72, ['thorn-tap', 'pixel-flare', 'spore-volley', 'furnace-roar'], 'Firefly with pixel wings'),
  battlePet('stratamole', 'lead-dba', 'Stratamole', ['earth'], 72, 60, 62, 46, ['pebble-toss', 'backup-restore', 'tide-rush', 'bedrock-slam'], 'Mole that stores data in layered tunnels'),
  battlePet('pipeel', 'lead-devops', 'Pipeel', ['water', 'metal'], 62, 64, 60, 54, ['ripple-tap', 'pipeline-barrage', 'cog-crunch', 'monsoon-crash'], 'Eel made of riveted pipe segments'),
  battlePet('silksentry', 'lead-qa', 'Silksentry', ['nature'], 58, 54, 66, 62, ['thorn-tap', 'test-web', 'crosswind-slash', 'canopy-crush'], 'Spider that weaves bug-catching webs'),
  battlePet('lockadillo', 'lead-security', 'Lockadillo', ['metal'], 66, 52, 72, 50, ['rivet-jab', 'lockdown', 'kiln-burst', 'anvil-drop'], 'Armadillo with a vault-door shell'),
]);

const BATTLE_PLAYER_PET_ID = 'obsidrake';

function battlePetById(id) { return BATTLE_PETS.find((p) => p.id === id) || null; }
function battlePetByOwner(ownerId) { return BATTLE_PETS.find((p) => p.ownerId === ownerId) || null; }
function battleSkillById(id) { return Object.prototype.hasOwnProperty.call(BATTLE_SKILLS, id) ? BATTLE_SKILLS[id] : null; }

// Structure check of the static data. ownerIds = the desk ids that must each own exactly one pet. Returns a list of problems ([] when fine).
function battleValidateData(ownerIds) {
  const errs = [];
  const C = BATTLE_CONST;
  if (BATTLE_PETS.length !== ownerIds.length) errs.push('pet count ' + BATTLE_PETS.length + ' != ' + ownerIds.length);
  const owners = BATTLE_PETS.map((p) => p.ownerId).sort().join('|');
  if (owners !== ownerIds.slice().sort().join('|')) errs.push('owner ids differ from the desk ids');
  const seen = { id: new Set(), name: new Set(), el: new Set(), stats: new Set(), sig: new Set(), set: new Set() };
  const dup = (kind, key, label) => { if (seen[kind].has(key)) errs.push('duplicate ' + label + ': ' + key); seen[kind].add(key); };
  for (const p of BATTLE_PETS) {
    dup('id', p.id, 'id'); dup('name', p.name, 'name');
    dup('el', p.elements.slice().sort().join('+'), 'element combination');
    dup('stats', Object.values(p.baseStats).sort((a, b) => a - b).join(','), 'stat distribution');
    dup('sig', p.signatureId, 'signature');
    const b = p.baseStats;
    if (b.hp + b.atk + b.def + b.spd !== C.BST) errs.push(p.id + ': base stat total ' + (b.hp + b.atk + b.def + b.spd));
    if (b.hp < C.STAT_MIN_HP || b.atk > C.STAT_MAX_ATK || b.def < C.STAT_MIN_DEF) errs.push(p.id + ': base stat outside the roster bounds');
    if (p.elements.length < 1 || p.elements.length > 2 || p.elements.some((e) => !C.ELEMENT_ORDER.includes(e))) errs.push(p.id + ': bad elements');
    if (p.moves.length !== 4) { errs.push(p.id + ': needs 4 moves'); continue; }
    const ids = p.moves.map((m) => m.skillId);
    dup('set', ids.slice().sort().join('+'), 'move set');
    const sk = ids.map(battleSkillById);
    if (sk.some((s) => !s)) { errs.push(p.id + ': unknown skill'); continue; }
    const want = ['light', 'signature', 'medium', 'heavy'];
    sk.forEach((s, i) => { if (s.tier !== want[i]) errs.push(p.id + ': move ' + i + ' should be ' + want[i]); });
    if (p.signatureId !== ids[1]) errs.push(p.id + ': signature mismatch');
    if (p.moves.map((m) => m.unlockLevel).join() !== [1, 1, C.UNLOCK_MEDIUM, C.UNLOCK_HEAVY].join()) errs.push(p.id + ': unlock levels');
    if (!(sk[0].kind === 'attack' && sk[0].energy === 0 && p.moves[0].unlockLevel === 1)) errs.push(p.id + ': no damage skill with 0 Energy at level 1');
    const own = new Set(p.elements);
    if (!own.has(sk[0].element) || !own.has(sk[1].element)) errs.push(p.id + ': light and signature must share an element with the pet');
  }
  const used = new Set();
  for (const p of BATTLE_PETS) p.moves.forEach((m) => used.add(m.skillId));
  for (const id of Object.keys(BATTLE_SKILLS)) {
    const s = BATTLE_SKILLS[id];
    if (!used.has(id)) errs.push('skill never used: ' + id);
    if (s.kind === 'attack' && s.power * s.hits > C.POWER_HEAVY) errs.push(id + ': total power above ' + C.POWER_HEAVY);
    if (s.effect && s.effect.type === 'rally' && C.RALLY_MIN + C.RALLY_SPAN > C.POWER_HEAVY) errs.push(id + ': rally above the power cap');
    if (s.tier !== 'signature') {
      const r = BATTLE_TIER_RULES[s.tier];
      if (s.power !== r.power || s.accuracy !== r.accuracy || s.energy !== r.energy) errs.push(id + ': pool values');
    }
  }
  return errs;
}
