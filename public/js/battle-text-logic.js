'use strict';

// ---------- duel texts: engine events -> lines and animation cues, result headings, blocked reasons (pure, no DOM) ----------
// Needs battle-data.js. The page (battle-ui.js, battle-scene.js) plays the steps in order: one text line, one animation cue, the HP and Energy to show after it.
// All strings are English. BATTLE_FORBIDDEN_TERMS lists words the duel must never use; the tests scan every string produced here.

const BATTLE_FORBIDDEN_TERMS = ['PP', 'STAB', 'super effective', 'not very effective', 'faint', 'Pokedex', 'Pokémon', 'Nintendo', 'trainer battle', 'wild '];

const BATTLE_MENU = Object.freeze([
  { id: 'fight', label: 'SKILL' },
  { id: 'bag', label: 'BAG' },
  { id: 'pet', label: 'PET' },
  { id: 'run', label: 'RUN' },
]);

function battleIntroText(agentName) { return agentName + ' is up for a duel!'; }

// names = [player pet name, opponent pet name]. Returns the steps of a list of events: [{ text, anim, hp, energy, sfx }].
// anim: { k: 'attack' | 'hit' | 'ko' | 'heal' | 'guard' | 'buff' | 'debuff' | 'run', side, dmg } or null.
function battleStepsFor(events, names) {
  const steps = [];
  const who = (i) => names[i];
  for (const e of events) {
    const sk = e.skillId ? battleSkillById(e.skillId) : null;
    const step = (text, anim) => steps.push({ text, anim: anim || null, hp: e.hp, energy: e.energy });
    switch (e.t) {
      case 'use': step(who(e.side) + ' used ' + sk.name + '!', { k: 'attack', side: e.side }); break;
      case 'swap': step(who(e.side) + ' is out of Energy and used ' + battleSkillById(e.to).name + ' instead.', null); break;
      case 'miss': step('It missed!', null); break;
      case 'hit': {
        const first = e.hit === 0, parts = [];
        if (e.score > 0) parts.push('Strong hit!'); else if (e.score < 0) parts.push('Weak hit.');
        if (e.crit) parts.push('A critical hit!');
        if (e.hits > 1 && !first) parts.length = 0;
        step(parts.join(' '), { k: 'hit', side: e.target, dmg: e.damage });
        break;
      }
      case 'heal': step(e.source === 'drain' ? who(e.side) + ' drained ' + e.amount + ' HP.' : who(e.side) + ' healed ' + e.amount + ' HP.', { k: 'heal', side: e.side }); break;
      case 'snack': step(who(e.side) + ' ate a Snack and healed ' + e.amount + ' HP.', { k: 'heal', side: e.side }); break;
      case 'recoil': step(who(e.side) + ' was hurt by recoil.', { k: 'hit', side: e.side, dmg: e.amount }); break;
      case 'guard': step(who(e.side) + ' took a guarded stance!', { k: 'guard', side: e.side }); break;
      case 'energyDrain': step(who(e.side) + ' lost ' + e.amount + ' Energy.', { k: 'debuff', side: e.side }); break;
      case 'speed': step(e.stage > 0 ? who(e.side) + ' got faster!' : who(e.side) + ' got slower!', { k: e.stage > 0 ? 'buff' : 'debuff', side: e.side }); break;
      case 'ko': step(who(e.side) + ' was knocked out!', { k: 'ko', side: e.side }); break;
      case 'run': step('You got away safely.', { k: 'run', side: 0 }); break;
      case 'end':
        if (e.reason === 'decision') {
          const r = e.result;
          step(r === 'draw' ? 'Time is up! It is a draw.' : 'Time is up! ' + (r === 'win' ? who(0) : who(1)) + ' leads.', null);
        }
        break;
      default: break; // turn, turnEnd: no text
    }
  }
  return steps;
}

function battleResultHeading(result, agentName) {
  return { win: 'You won!', loss: 'You lost.', draw: 'It was a draw.', fled: 'You got away.', interrupted: agentName + ' got called back to work!' }[result] || '';
}

// Lines of the result screen from battleStoreFinish() output (battle-store-logic.js). names = [player pet, agent pet].
function battleResultLines(res, names) {
  const lines = [];
  const p = res.player, a = res.agent;
  if (p.gain > 0) lines.push('+' + p.gain + ' EXP' + (p.max ? ' (MAX)' : ''));
  for (const lv of p.levelUps) {
    lines.push(names[0] + ' reached Lv ' + lv + '!');
    for (const u of p.unlocks) if (u.level === lv) lines.push('Learned ' + battleSkillById(u.skillId).name + '!');
  }
  if (a.gain > 0) lines.push(names[1] + ' gained ' + a.gain + ' EXP.');
  if (res.result === 'win') lines.push('Win streak ' + res.streak.cur + ' (best ' + res.streak.best + ')');
  return lines;
}

// Why a duel with this agent cannot start now ('' when it can). Texts are shared with the order checks. ctx: { status, active, cooldownLeft, replay, dragonResting, isGuest }
function battleBlockedReason(ctx) {
  if (ctx.isGuest) return 'No pet here';
  if (ctx.status === 'working') return 'Busy working';
  if (ctx.status === 'waiting') return 'Waiting for input';
  if (ctx.active) return 'Duel in progress';
  if (ctx.cooldownLeft > 0) return 'Resting after a duel';
  if (ctx.replay) return 'Replay is playing';
  if (ctx.dragonResting) return 'Your dragon is resting';
  return '';
}

// Pet info panel (the PET button): rows of text for the player's pet at a level.
function battleInfoLines(pet, level, exp) {
  const st = battleStatsAt(pet, level);
  const lines = [pet.name + '  Lv ' + level, 'Element: ' + pet.elements.map((e) => BATTLE_ELEMENT_LABELS[e]).join(' + '), 'HP ' + st.maxHp + '  ATK ' + st.atk + '  DEF ' + st.def + '  SPD ' + st.spd];
  const max = battleExpMax();
  lines.push(level >= BATTLE_CONST.LEVEL_CAP ? 'EXP MAX' : 'EXP ' + exp + ' / ' + battleTotal(level + 1));
  for (const m of pet.moves) {
    const sk = battleSkillById(m.skillId);
    lines.push((m.unlockLevel <= level ? '' : 'Lv ' + m.unlockLevel + ': ') + sk.name + ' (' + BATTLE_ELEMENT_LABELS[sk.element] + ', ' + sk.energy + ' Energy)');
  }
  return lines;
}

// The small line under the name of a skill in the skill list.
function battleSkillRowText(sk) { return BATTLE_ELEMENT_LABELS[sk.element] + '  ' + (sk.energy ? sk.energy + ' Energy' : 'Free'); }

// The record per agent for the Status tab: those with at least one finished duel, most wins first (then fewest losses, then the id), at most n.
function battleLeaderboard(store, n) {
  const rows = [];
  for (const id of Object.keys(store.rec)) {
    const r = store.rec[id], total = r.w + r.l + r.d + r.f;
    if (total > 0) rows.push({ id, w: r.w, l: r.l, d: r.d, f: r.f });
  }
  rows.sort((a, b) => b.w - a.w || a.l - b.l || (a.id < b.id ? -1 : 1));
  return rows.slice(0, n);
}
const battleRecordText = (r) => r.w + 'W ' + r.l + 'L ' + r.d + 'D ' + r.f + 'F';
