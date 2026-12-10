'use strict';

// ---------- the dragon as a target: pet it, feed it (pure, no DOM) ----------
// For fun and local to the page, like the social actions: nothing changes a desk or a status and nothing is sent to the server.
// The runtime (the card, the hearts, the bubble) is in pet-care.js; this file only decides what is said and when.

const PET_CARE_COOLDOWN_MS = 1500;   // between two actions
const PET_CARE_MS = 3200;            // how long the answer stays above the dragon
const PET_JOY_MS = 2200;             // how long it hops and wags after an action
const PET_FULL_COUNT = 3;            // fed this many times within PET_FULL_MS, it is full
const PET_FULL_MS = 60000;

const PET_CARE_ACTIONS = [
  { id: 'pet', label: 'Elus', icon: '\u{1F590}' },
  { id: 'feed', label: 'Kasih makan', icon: '\u{1F356}' },
  { id: 'rest', label: 'Istirahat', icon: '\u{1F4A4}' }, // it lies down where it is and stops following him; the same chip then reads PET_WAKE_LABEL
];
const PET_WAKE_LABEL = 'Ikut Alif', PET_WAKE_ICON = '\u{1F43E}';

// Every line fits a bubble (32 characters).
const PET_CARE_REPLIES = {
  pet: ['Grrr... enak banget', '*ekor goyang-goyang*', 'Rrrr, jangan berhenti', '*lirik manja*'],
  feed: ['Nyam nyam nyam!', '*lahap banget*', 'Daging! Mantap!', 'Rawr, enak!'],
  full: ['Udah kenyang, makasih', '*perut buncit*', 'Hoaam... kenyang'],
  rest: ['Zzz... istirahat dulu ya', '*menguap lebar*', 'Hoaam, mau tidur...'],
  wake: ['Oke, ikut lagi!', 'Siap, jalan!', '*bangun semangat*'],
};

function petCareActionById(id) {
  return PET_CARE_ACTIONS.find((a) => a.id === id) || null;
}

// May an action be done now? `last` is when the last one was (undefined / 0: never).
function petCareReady(last, now) {
  return !(last > 0) || now - last >= PET_CARE_COOLDOWN_MS;
}

// Is it full? `fed` is a list of the times it was fed.
function petCareFull(fed, now) {
  return fed.filter((t) => now - t < PET_FULL_MS).length >= PET_FULL_COUNT;
}

// The times still worth remembering.
function petCarePrune(fed, now) {
  return fed.filter((t) => now - t < PET_FULL_MS);
}

// What the dragon answers (n rotates the lines). A full dragon turns food down. '' for an unknown action.
function petCareReply(actionId, full, n) {
  if (!petCareActionById(actionId) && actionId !== 'wake') return ''; // 'wake' answers the rest chip when it is pressed again
  const pool = actionId === 'feed' && full ? PET_CARE_REPLIES.full : PET_CARE_REPLIES[actionId];
  return pool[Math.abs(Math.floor(Number(n) || 0)) % pool.length];
}

// The icon above the dragon: food it turned down shows the full belly instead.
function petCareIcon(actionId, full) {
  if (actionId === 'wake') return PET_WAKE_ICON;
  const act = petCareActionById(actionId);
  if (!act) return '';
  return actionId === 'feed' && full ? '\u{1F634}' : act.icon;
}
