'use strict';

// ---------- saved duel progress: validation, parsing and applying a finished duel (pure, no storage) ----------
// Needs battle-data.js and battle-exp.js. The runtime (localStorage, the notice when saving fails) is in battle-store.js. Saved as
// { v: 1, exp: { ownerId -> EXP }, rec: { agentId -> { w, l, d, f, t } }, day: 'YYYY-MM-DD', n: { agentId -> finished duels today }, streak: { cur, best } }.
// Nothing about a running duel is saved; a reload drops it. Cooldowns are kept in memory by the page only.

const BATTLE_STORE_KEY = 'alifgunadi-office.pet-battle';
const BATTLE_STORE_SCHEMA = 1;
const BATTLE_STORE_MAX_CHARS = 100000;
const BATTLE_STORE_COUNTER_MAX = 999999;
const BATTLE_STORE_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function battleStoreNew() { return { exp: Object.create(null), rec: Object.create(null), day: '', n: Object.create(null), streak: { cur: 0, best: 0 } }; }

function battleStoreInt(v, max) {
  if (typeof v !== 'number' || !isFinite(v)) return null;
  const n = Math.floor(v);
  return n < 0 ? null : Math.min(max, n);
}

function battleStoreDayKey(nowMs) {
  if (typeof nowMs !== 'number' || !isFinite(nowMs)) return '';
  const d = new Date(nowMs);
  if (isNaN(d.getTime())) return '';
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

function battleStoreOwnerOk(id) { return typeof id === 'string' && BATTLE_PETS.some((p) => p.ownerId === id); }
function battleStoreAgentOk(id) { return battleStoreOwnerOk(id) && id !== battlePetById(BATTLE_PLAYER_PET_ID).ownerId; }

// Text -> store. Anything unreadable gives a fresh store; invalid entries inside a readable blob are dropped one by one.
function battleStoreParse(text) {
  const s = battleStoreNew();
  if (typeof text !== 'string' || text.length === 0 || text.length > BATTLE_STORE_MAX_CHARS) return s;
  let o;
  try { o = JSON.parse(text); } catch (e) { return s; }
  if (!o || typeof o !== 'object' || Array.isArray(o) || o.v !== BATTLE_STORE_SCHEMA) return s;
  const max = battleExpMax();
  if (o.exp && typeof o.exp === 'object') for (const id of Object.keys(o.exp)) { const x = battleStoreInt(o.exp[id], max); if (battleStoreOwnerOk(id) && x !== null) s.exp[id] = x; }
  if (o.rec && typeof o.rec === 'object') {
    for (const id of Object.keys(o.rec)) {
      const r = o.rec[id];
      if (!battleStoreAgentOk(id) || !r || typeof r !== 'object') continue;
      const w = battleStoreInt(r.w, BATTLE_STORE_COUNTER_MAX), l = battleStoreInt(r.l, BATTLE_STORE_COUNTER_MAX), d = battleStoreInt(r.d, BATTLE_STORE_COUNTER_MAX), f = battleStoreInt(r.f, BATTLE_STORE_COUNTER_MAX);
      if (w === null || l === null || d === null || f === null) continue;
      s.rec[id] = { w, l, d, f, t: typeof r.t === 'number' && isFinite(r.t) && r.t >= 0 ? Math.floor(r.t) : 0 };
    }
  }
  if (typeof o.day === 'string' && BATTLE_STORE_DAY_RE.test(o.day)) {
    s.day = o.day;
    if (o.n && typeof o.n === 'object') for (const id of Object.keys(o.n)) { const x = battleStoreInt(o.n[id], BATTLE_STORE_COUNTER_MAX); if (battleStoreAgentOk(id) && x !== null) s.n[id] = x; }
  }
  if (o.streak && typeof o.streak === 'object') {
    const cur = battleStoreInt(o.streak.cur, BATTLE_STORE_COUNTER_MAX), best = battleStoreInt(o.streak.best, BATTLE_STORE_COUNTER_MAX);
    if (cur !== null && best !== null) s.streak = { cur: Math.min(cur, best), best };
  }
  return s;
}

function battleStoreSerialize(s) {
  const plain = (m) => { const out = {}; for (const k of Object.keys(m)) out[k] = m[k]; return out; };
  return JSON.stringify({ v: BATTLE_STORE_SCHEMA, exp: plain(s.exp), rec: plain(s.rec), day: s.day, n: plain(s.n), streak: s.streak });
}

function battleStoreExp(s, ownerId) { return s.exp[ownerId] || 0; }
function battleStoreLevel(s, ownerId) { return battleLevelOf(battleStoreExp(s, ownerId)); }

// Rival Sync when a duel is accepted: lifts the agent's pet, never the player's. Returns true when the EXP changed.
function battleStoreSync(s, agentId) {
  if (!battleStoreAgentOk(agentId)) return false;
  const was = battleStoreExp(s, agentId), now = battleRivalSync(was, battleStoreLevel(s, battlePetById(BATTLE_PLAYER_PET_ID).ownerId));
  if (now === was) return false;
  s.exp[agentId] = now;
  return true;
}

function battleStoreRollDay(s, nowMs) {
  const day = battleStoreDayKey(nowMs);
  if (day && s.day !== day) { s.day = day; s.n = Object.create(null); }
}

const BATTLE_OPPOSITE = Object.freeze({ win: 'loss', loss: 'win', draw: 'draw', fled: 'fled', interrupted: 'interrupted' });

// Applies a finished duel. result is from the player's side. playerLevel and oppLevel are the levels the duel was fought at (after Rival Sync).
// Returns what the result screen shows: { result, player: { gain, before, after, levelUps, unlocks, max }, agent: { gain, before, after }, n, streak }.
function battleStoreFinish(s, o) {
  const playerOwner = battlePetById(BATTLE_PLAYER_PET_ID).ownerId, agentId = o.agentId, result = o.result;
  battleStoreRollDay(s, o.now);
  const counted = result === 'win' || result === 'loss' || result === 'draw';
  const n = (s.n[agentId] || 0) + 1;
  const pGain = battleExpGain(o.playerLevel, o.oppLevel, result, n), aGain = battleExpGain(o.oppLevel, o.playerLevel, BATTLE_OPPOSITE[result], n);
  const p = battleApplyExp(battleStoreExp(s, playerOwner), pGain, battlePetById(BATTLE_PLAYER_PET_ID));
  const a = battleApplyExp(battleStoreExp(s, agentId), aGain, battlePetByOwner(agentId));
  s.exp[playerOwner] = p.exp; s.exp[agentId] = a.exp;
  if (result !== 'interrupted') {
    const r = s.rec[agentId] || (s.rec[agentId] = { w: 0, l: 0, d: 0, f: 0, t: 0 });
    const key = { win: 'w', loss: 'l', draw: 'd', fled: 'f' }[result];
    r[key] = Math.min(BATTLE_STORE_COUNTER_MAX, r[key] + 1);
    r.t = typeof o.now === 'number' && isFinite(o.now) ? Math.floor(o.now) : r.t;
    if (result === 'win') { s.streak.cur = Math.min(BATTLE_STORE_COUNTER_MAX, s.streak.cur + 1); s.streak.best = Math.max(s.streak.best, s.streak.cur); } else s.streak.cur = 0;
  }
  if (counted) s.n[agentId] = n;
  return { result, player: { gain: pGain, before: p.before, after: p.after, levelUps: p.levelUps, unlocks: p.unlocks, max: p.max }, agent: { gain: aGain, before: a.before, after: a.after }, n: counted ? n : (s.n[agentId] || 0), streak: { cur: s.streak.cur, best: s.streak.best } };
}
