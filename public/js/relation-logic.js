'use strict';

// ---------- relationship between AlifGunadi and each character: points, tier, level (pure, no DOM, no storage) ----------
// Everything is local to the page and for fun: nothing changes a desk, a status or the server. The runtime (localStorage, the pop-up chip, the Status tab
// summary, the reset item of the gear menu) is in relation.js. State: { e: { id -> { p points, d day 'YYYY-MM-DD', t points today, n rewarded actions today,
// u last award (ms since epoch), a last action id } } }. The tier and the level are always derived from the points, never stored.

const RELATION_SCHEMA = 1;
const RELATION_MAX_ENTRIES = 64;
const RELATION_MAX_POINTS = 5000;
const RELATION_MAX_LEVEL = 20;
const RELATION_DAILY_CAP = 20;       // points per character per local day
const RELATION_DECAY = 0.7;          // the n-th rewarded action of the day on one character gives base * 0.7^(n-1), at least 1
const RELATION_PARSE_MAX_CHARS = 100000;
const RELATION_ID_RE = /^[a-z0-9][a-z0-9:_.-]{0,63}$/i;
const RELATION_DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

const RELATION_TIERS = [
  { id: 'stranger', label: 'Stranger', min: 0 },
  { id: 'acquaintance', label: 'Acquaintance', min: 20 },
  { id: 'close', label: 'Close', min: 80 },
  { id: 'best', label: 'Best friend', min: 200 },
];
// Closer characters glance up at him from further away and more often: [radius factor, cooldown factor] on REACT_RADIUS and REACT_COOLDOWN_MS (interact-logic.js).
const RELATION_GREET = [
  { radius: 1, cooldown: 1 },
  { radius: 1.15, cooldown: 0.8 },
  { radius: 1.3, cooldown: 0.6 },
  { radius: 1.5, cooldown: 0.45 },
];
const RELATION_WARM_ACTIONS = ['flower', 'hug', 'holdhands', 'coffeetogether'];

function relationNew() { return { e: Object.create(null) }; }

function relationIdOk(id) { return typeof id === 'string' && RELATION_ID_RE.test(id); }

// Local day of a time, 'YYYY-MM-DD'. '' for a time that is not a number.
function relationDayKey(nowMs) {
  if (typeof nowMs !== 'number' || !isFinite(nowMs)) return '';
  const d = new Date(nowMs);
  if (isNaN(d.getTime())) return '';
  const p = (n) => (n < 10 ? '0' : '') + n;
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
}

// Base points of an action: a social emote 3 (the warm ones 4), a topic 2, an order 1 (sending it back 0), caring for the dragon 2.
function relationBase(kind, actionId) {
  if (kind === 'emote') return RELATION_WARM_ACTIONS.includes(actionId) ? 4 : 3;
  if (kind === 'topic') return 2;
  if (kind === 'order') return actionId === 'back' ? 0 : 1;
  if (kind === 'pet') return 2;
  return 0;
}

// Index in RELATION_TIERS (0 Asing .. 3 Sahabat).
function relationTier(points) {
  const p = Number(points) || 0;
  let t = 0;
  for (let i = 0; i < RELATION_TIERS.length; i++) if (p >= RELATION_TIERS[i].min) t = i;
  return t;
}

// 1 + floor(sqrt(points / 10)), at most 20: 0 -> 1, 10 -> 2, 40 -> 3, 90 -> 4 ...
function relationLevel(points) {
  const p = Math.max(0, Number(points) || 0);
  return Math.min(RELATION_MAX_LEVEL, 1 + Math.floor(Math.sqrt(p / 10)));
}

// How far through the current level (0..1); 1 at the top level.
function relationProgress(points) {
  const p = Math.max(0, Number(points) || 0), l = relationLevel(p);
  if (l >= RELATION_MAX_LEVEL) return 1;
  const lo = 10 * (l - 1) * (l - 1), hi = 10 * l * l;
  return Math.min(1, Math.max(0, (p - lo) / (hi - lo)));
}

function relationGreetScale(tierIdx) {
  return RELATION_GREET[tierIdx >= 0 && tierIdx < RELATION_GREET.length ? Math.floor(tierIdx) : 0];
}

// Gives the points of one accepted action. Mutates `state`. Returns { gained, tierUp }; gained 0 when the id or the action is not rewarded or the day's cap is reached.
function relationAward(state, id, kind, actionId, nowMs) {
  const none = { gained: 0, tierUp: false };
  const base = relationBase(kind, actionId), day = relationDayKey(nowMs);
  if (!state || !state.e || !relationIdOk(id) || !(base > 0) || !day) return none;
  const action = relationIdOk(actionId) ? actionId : '';
  const old = state.e[id];
  const e = old || { p: 0, d: day, t: 0, n: 0, u: 0, a: '' };
  if (e.d !== day) { e.d = day; e.t = 0; e.n = 0; }
  let g = Math.max(1, Math.round(base * Math.pow(RELATION_DECAY, e.n)));
  if (action && e.a === action) g = 1; // the same action again and again is worth the minimum
  g = Math.min(g, RELATION_DAILY_CAP - e.t, RELATION_MAX_POINTS - e.p);
  if (g <= 0) return none;
  const before = relationTier(e.p);
  e.p += g; e.t += g; e.n += 1; e.a = action; e.u = nowMs;
  state.e[id] = e;
  relationEvict(state, id);
  return { gained: g, tierUp: relationTier(e.p) > before };
}

// Keeps at most RELATION_MAX_ENTRIES: the one touched longest ago goes first, never `keep`.
function relationEvict(state, keep) {
  const ids = Object.keys(state.e);
  while (ids.length > RELATION_MAX_ENTRIES) {
    let at = -1;
    for (let i = 0; i < ids.length; i++) {
      if (ids[i] === keep) continue;
      if (at < 0 || state.e[ids[i]].u < state.e[ids[at]].u) at = i;
    }
    if (at < 0) break;
    delete state.e[ids[at]];
    ids.splice(at, 1);
  }
}

// The best relationships first: [{ id, points, tier, level }], at most n, characters in `exclude` left out. Ties: older id first (stable).
function relationTop(state, n, exclude) {
  if (!state || !state.e) return [];
  const skip = Array.isArray(exclude) ? exclude : [];
  return Object.keys(state.e)
    .filter((id) => !skip.includes(id) && state.e[id].p > 0)
    .sort((a, b) => state.e[b].p - state.e[a].p || (a < b ? -1 : a > b ? 1 : 0))
    .slice(0, Math.max(0, n | 0))
    .map((id) => ({ id, points: state.e[id].p, tier: relationTier(state.e[id].p), level: relationLevel(state.e[id].p) }));
}

function relationSerialize(state) {
  return JSON.stringify({ v: RELATION_SCHEMA, e: state && state.e ? state.e : {} });
}

const relationInt = (v, lo, hi, fallback) => (typeof v === 'number' && isFinite(v) ? Math.min(hi, Math.max(lo, Math.floor(v))) : fallback);

// Reads what relationSerialize wrote. Anything unexpected (not a string, bad JSON, another version, a bad entry) is dropped; never throws.
function relationParse(text) {
  const out = relationNew();
  if (typeof text !== 'string' || !text || text.length > RELATION_PARSE_MAX_CHARS) return out;
  let raw;
  try { raw = JSON.parse(text); } catch { return out; }
  if (!raw || typeof raw !== 'object' || raw.v !== RELATION_SCHEMA || !raw.e || typeof raw.e !== 'object' || Array.isArray(raw.e)) return out;
  for (const id of Object.keys(raw.e)) {
    const x = raw.e[id];
    if (!relationIdOk(id) || !x || typeof x !== 'object') continue;
    const p = relationInt(x.p, 0, RELATION_MAX_POINTS, -1);
    if (p < 0) continue;
    out.e[id] = {
      p,
      d: typeof x.d === 'string' && RELATION_DAY_RE.test(x.d) ? x.d : '',
      t: relationInt(x.t, 0, RELATION_DAILY_CAP, 0),
      n: relationInt(x.n, 0, 1000, 0),
      u: relationInt(x.u, 0, 8.64e15, 0),
      a: relationIdOk(x.a) ? x.a : '',
    };
  }
  relationEvict(out, '');
  return out;
}
