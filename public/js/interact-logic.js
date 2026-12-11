'use strict';

// ---------- AlifGunadi and the other characters: the social actions, what they answer, when somebody glances up (pure, no DOM) ----------
// Everything here is for fun and local to the page: nothing changes a desk, a status or the server. The runtime (walking up to the
// character, the bubbles, the buttons in the agent card) is in interact.js; this file only decides what is said and when.

const INTERACT_COOLDOWN_MS = 1500;   // between two actions on the same character
const INTERACT_NEAR = 110;           // he is "there" when he stands this close to it (world units)
const REACT_RADIUS = 80;             // somebody glances up when he comes this close...
const REACT_COOLDOWN_MS = 45000;     // ...but at most once in this time
const EMOTE_MS = 3600;               // how long an answer stays above a character
const GLANCE_MS = 1800;              // how long a glance (a wave and the eyes turned to him) lasts
const BOW_RADIUS = 100;              // somebody who stands this close to him bows to him (once per approach)...
const BOW_REARM = 150;               // ...and bows again only after it has been this far away
const WAKE_RADIUS = 130;             // somebody asleep at the desk wakes up when he passes this close...
const WAKE_MS = 120000;              // ...and stays awake (no sleepy face, no z) for two minutes after the last time he was that close
const BOW_MS = 2200;                 // how long one bow lasts: stand up from the desk, bow (down in two steps, held, up), stand a moment, sit down again

const INTERACT_EMOTES = [
  { id: 'wave', label: 'Sapa', icon: '👋' },
  { id: 'highfive', label: 'High-five', icon: '✋' },
  { id: 'coffee', label: 'Kasih kopi', icon: '☕' },
  { id: 'cheer', label: 'Semangatin', icon: '💪' },
  { id: 'hug', label: 'Peluk', icon: '🤗' },
  { id: 'holdhands', label: 'Gandeng tangan', icon: '🤝' },
  { id: 'coffeetogether', label: 'Ngopi bareng', icon: '☕' },
  { id: 'flower', label: 'Kasih bunga', icon: '🌸' },
];
const INTERACT_TOPICS = [
  { id: 'ask-work', label: 'Lagi ngapain?', icon: '💬' },
  { id: 'ask-tired', label: 'Capek nggak?', icon: '😅' },
  { id: 'ask-lunch', label: 'Makan yuk', icon: '🍜' },
];

// What each role is busy with when it is asked (a role that is not listed, a guest, uses "default").
const INTERACT_WORK = {
  'product-manager': 'Rapihin requirement',
  'lead-business-analyst': 'Bedah business rule',
  'lead-solution-engineer': 'Mikirin desain solusi',
  'lead-ux': 'Ngerapihin alur user',
  'lead-system-analyst': 'Nulis spek sistem',
  'lead-software-engineer': 'Ngoding fitur',
  'lead-ui': 'Nyusun komponen UI',
  'lead-qa': 'Nyari bug di edge case',
  'lead-security': 'Ngecek celah keamanan',
  'lead-dba': 'Ngoptimasi query',
  'lead-devops': 'Ngurus pipeline',
  default: 'Lagi ngerjain tugas',
};

// Answers per action and per state of the desk (working, waiting, done; anything else counts as idle). Every line fits a bubble (32 characters).
const INTERACT_REPLIES = {
  wave: {
    working: ['Hai! Lagi fokus nih', 'Halo, bentar ya', 'Yo! Lagi sibuk'],
    waiting: ['Hai! Nunggu input nih', 'Halo, nungguin lo'],
    idle: ['Halo bos!', 'Hai! Santai nih', 'Yo, sini sini'],
    done: ['Hai! Baru kelar nih', 'Halo, tugas beres'],
  },
  highfive: {
    working: ['Tos! Lanjut kerja ya', 'Tos! Gas terus'],
    waiting: ['Tos! Sambil nunggu'],
    idle: ['Tos!', 'Yeay, tos!', 'Mantap, tos!'],
    done: ['Tos! Udah kelar nih'],
  },
  coffee: {
    working: ['Wah makasih, pas banget', 'Kopi! Lanjut ngebut'],
    waiting: ['Makasih! Sambil nunggu'],
    idle: ['Asik, kopi gratis', 'Makasih bos!'],
    done: ['Pas habis kelar, makasih'],
  },
  cheer: {
    working: ['Siap, semangat!', 'Gas terus!'],
    waiting: ['Makasih, sabar nunggu'],
    idle: ['Siap, abis ini gas', 'Thanks, siap!'],
    done: ['Thanks, udah kelar kok!'],
  },
  hug: {
    working: ['Aww, makasih! Lanjut ya', 'Hehe, peluk dulu'],
    waiting: ['Aww, makasih bos'],
    idle: ['Aww, makasih!', 'Peluk balik, hehe'],
    done: ['Aww, abis kelar dipeluk'],
  },
  holdhands: {
    working: ['Hehe, bentar ya, kerja dulu', 'Ayo jalan bareng nanti'],
    waiting: ['Ayo, sambil nunggu'],
    idle: ['Ayo jalan bareng!', 'Hehe, gas gandengan'],
    done: ['Ayo, udah kelar kok'],
  },
  coffeetogether: {
    working: ['Ngopi bentar, abis ini lanjut', 'Boleh, ngopi dulu'],
    waiting: ['Ayo ngopi, sambil nunggu'],
    idle: ['Ayo ngopi bareng!', 'Gas, ngopi santai'],
    done: ['Ayo ngopi, udah kelar'],
  },
  flower: {
    working: ['Wah bunga! Makasih ya', 'Cantik banget, makasih'],
    waiting: ['Bunga! Makasih ya'],
    idle: ['Wah bunga, makasih!', 'Aww, suka banget'],
    done: ['Bunga! Hadiah abis kelar'],
  },
  'ask-work': {
    waiting: ['Nunggu input dari lo nih'],
    idle: ['Lagi santai, belum ada tugas', 'Belum ada kerjaan nih'],
    done: ['Baru beres satu tugas'],
  },
  'ask-tired': {
    working: ['Lumayan, tapi masih kuat', 'Capek dikit, gas lagi'],
    waiting: ['Nggak, cuma nunggu aja'],
    idle: ['Santai kok, nggak capek', 'Seger, habis istirahat'],
    done: ['Capek tapi puas, udah kelar'],
  },
  'ask-lunch': {
    working: ['Nanti ya, lagi nanggung', 'Habis ini deh'],
    waiting: ['Boleh, sambil nunggu!'],
    idle: ['Ayo! Gue ikut', 'Gas, laper nih'],
    done: ['Ayo, habis kelar enak makan'],
  },
};

// Warmer lines from somebody who knows him (relation-logic.js tier 1 Kenal, 2 Akrab, 3 Sahabat); used for the social emotes, every other answer. Every line fits a bubble (32 characters).
const INTERACT_WARM = [
  [],
  ['Hai lagi, senang deh', 'Halo lagi, bos!'],
  ['Wah, kangen nih!', 'Seneng banget ketemu lo', 'Sering mampir ya, hehe'],
  ['Sahabat sejati, makasih!', 'Lo emang yang terbaik', 'Duh, bikin hari gue, bos'],
];

function interactActionById(id) {
  return INTERACT_EMOTES.concat(INTERACT_TOPICS).find((a) => a.id === id) || null;
}

function interactGroup(status) {
  return status === 'working' || status === 'waiting' || status === 'done' ? status : 'idle';
}

// The answer of a character (roleId, in the state `status`) to an action. n picks one of several lines in turn. '' for an unknown action.
// tierIdx (optional, 0 = a stranger): from tier 1 on, a social emote gets a warmer line every other time.
function interactReply(actionId, roleId, status, n, tierIdx) {
  if (!interactActionById(actionId)) return '';
  const warm = INTERACT_WARM[tierIdx >= 0 && tierIdx < INTERACT_WARM.length ? Math.floor(tierIdx) : 0];
  const k = Math.abs(Math.floor(Number(n) || 0));
  if (warm.length && k % 2 === 1 && INTERACT_EMOTES.some((x) => x.id === actionId)) return warm[k % warm.length];
  const g = interactGroup(status);
  if (actionId === 'ask-work' && g === 'working') return (INTERACT_WORK[roleId] || INTERACT_WORK.default) + ' nih';
  const by = INTERACT_REPLIES[actionId] || {};
  const pool = by[g] || by.idle || [];
  if (!pool.length) return '';
  return pool[Math.abs(Math.floor(Number(n) || 0)) % pool.length];
}

// May an action be done now? `last` is when the last one was (undefined / 0: never).
function interactReady(last, now) {
  return !(last > 0) || now - last >= INTERACT_COOLDOWN_MS;
}

// Does somebody glance up now? dist = distance to him, last = when it last did (undefined / 0: never). radiusK and cooldownK (default 1) scale the
// radius and the cooldown for somebody close to him (relationGreetScale in relation-logic.js).
function reactionDue(dist, last, now, radiusK, cooldownK) {
  const rk = radiusK > 0 ? radiusK : 1, ck = cooldownK > 0 ? cooldownK : 1;
  return dist <= REACT_RADIUS * rk && (!(last > 0) || now - last >= REACT_COOLDOWN_MS * ck);
}

// Which way the eyes turn: dx = where he is, on the screen, from the one who looks (> 0: to the right).
function reactionLook(dx) {
  return dx > 1 ? 1 : dx < -1 ? -1 : 0;
}

// A bow, in 0 (upright), 1 (half) or 2 (deep) by the time since it started. The person is on their feet for the whole BOW_MS (bowActive): upright for the
// first 300 ms, a half bow, the deep bow held, a half bow up, upright again (like the walk, a few steps, not a smooth curve).
function bowLevel(age) {
  if (!(age >= 0) || age >= BOW_MS) return 0;
  return age < 300 ? 0 : age < 430 ? 1 : age < 1700 ? 2 : age < 1830 ? 1 : 0;
}

// Is a bow that started at `startedAt` (undefined / 0: never) still going on at `now`?
function bowActive(startedAt, now) {
  return startedAt > 0 && now - startedAt < BOW_MS;
}

// Does somebody start a bow now? dist = distance to him, armed = false right after a bow until it has been away (BOW_REARM).
function bowDue(dist, armed) {
  return armed !== false && dist <= BOW_RADIUS;
}
function bowRearm(dist) {
  return dist > BOW_REARM;
}

// Is a character kept awake (until the time `until`, undefined / 0: not) at `now`?
function awakeActive(until, now) {
  return until > 0 && now < until;
}
// Is he close enough to wake somebody up?
function wakeDue(dist) {
  return dist <= WAKE_RADIUS;
}
