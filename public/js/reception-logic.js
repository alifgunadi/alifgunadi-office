'use strict';

// ---------- the receptionist of the Lobby (pure, no DOM) ----------
// She is a person of the office, not an agent: she has no events and no desk status. She only answers, from what the page already knows about
// the desks, so nothing is sent to the server and nothing changes. The runtime (the card, the bubble, the drawing) is in reception.js.

const RECEPTION_COOLDOWN_MS = 1200;  // between two questions
const RECEPTION_SAY_MS = 4200;       // how long the answer stays above her
const RECEPTION_GREET_NEAR = 120;    // he comes this close to her desk and she greets him
const RECEPTION_GREET_FAR = 240;     // and he has to go this far away before she greets him again
const RECEPTION_GREET_GAP_MS = 90000;

const RECEPTION_ACTIONS = [
  { id: 'greet', label: 'Say hi', icon: '\u{1F44B}' },
  { id: 'status', label: 'Office status', icon: '\u{1F4CB}' },
  { id: 'attention', label: 'Needs attention', icon: '\u{1F514}' },
  { id: 'guests', label: 'Any guests?', icon: '\u{1F9D1}' },
  { id: 'time', label: 'What time is it?', icon: '\u{1F552}' },
  { id: 'directions', label: 'Directions', icon: '\u{1F9ED}' },
];

function receptionActionById(id) {
  return RECEPTION_ACTIONS.find((a) => a.id === id) || null;
}

function receptionReady(last, now) {
  return !(last > 0) || now - last >= RECEPTION_COOLDOWN_MS;
}

const pad2 = (n) => String(n).padStart(2, '0');

// Good morning / afternoon / evening for an hour 0-23.
function receptionGreeting(hour) {
  const h = Number.isFinite(hour) ? hour : 12;
  if (h >= 4 && h < 12) return 'Good morning';
  if (h >= 12 && h < 18) return 'Good afternoon';
  return 'Good evening';
}

const names = (list, max = 4) => {
  const ls = list.map((d) => d.label);
  return ls.length > max ? ls.slice(0, max).join(', ') + ' and ' + (ls.length - max) + ' more' : ls.join(', ');
};
const plural = (n, word) => n + ' ' + word + (n === 1 ? '' : 's');

// info: { now: Date, desks: [{ id, label, status, guest, placeholder }] }. The desks of the real agents (not AlifGunadi, not the placeholder visitor).
// Returns { icon, say, text }: say is short (it must fit the small bubble, about 18 characters), text is the whole answer for the card.
function receptionAnswer(actionId, info, count) {
  const now = info && info.now instanceof Date ? info.now : new Date();
  const desks = ((info && info.desks) || []).filter((d) => d && d.id !== 'main' && !d.placeholder);
  const agents = desks.filter((d) => !d.guest), guests = desks.filter((d) => d.guest);
  const act = receptionActionById(actionId);
  const icon = act ? act.icon : '\u{1F4AC}';
  if (actionId === 'greet') {
    const g = receptionGreeting(now.getHours());
    const lines = [[g + '!', g + ', Alif! Welcome to AlifGunadi Office. How can I help you?'],
      ['How can I help?', g + '! What can I do for you today?'],
      ['Hello, Alif!', 'Hello, welcome to AlifGunadi Office! Just ask if you need anything.']];
    const l = lines[Math.abs(count | 0) % lines.length];
    return { icon, say: l[0], text: l[1] };
  }
  if (actionId === 'status') {
    const working = agents.filter((d) => d.status === 'working'), waiting = agents.filter((d) => d.status === 'waiting');
    const idle = agents.length - working.length - waiting.length;
    const say = working.length + ' busy, ' + waiting.length + ' waiting';
    let text = 'Right now ' + working.length + ' of ' + plural(agents.length, 'agent') + ' are working, ' + waiting.length + ' waiting, ' + idle + ' idle.';
    if (working.length) text += ' Working: ' + names(working) + '.';
    return { icon, say, text };
  }
  if (actionId === 'attention') {
    const waiting = agents.filter((d) => d.status === 'waiting');
    if (!waiting.length) return { icon, say: 'All clear', text: 'No agent is waiting. All clear.' };
    return { icon, say: plural(waiting.length, 'agent') + ' waiting', text: plural(waiting.length, 'agent') + ' waiting: ' + names(waiting) + '. Please take a look.' };
  }
  if (actionId === 'guests') {
    if (!guests.length) return { icon, say: 'No guests yet', text: 'No guests have come in yet. The Guests room is still empty.' };
    return { icon, say: plural(guests.length, 'guest') + ' here', text: plural(guests.length, 'guest') + ' in the Guests room: ' + names(guests) + '.' };
  }
  if (actionId === 'time') {
    const hm = pad2(now.getHours()) + ':' + pad2(now.getMinutes());
    const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    return { icon, say: "It's " + hm, text: "It's " + hm + ' on ' + days[now.getDay()] + '.' };
  }
  if (actionId === 'directions') {
    return { icon, say: 'See the card', text: 'Lounge & Pantry is to the left of the Guests room. The CEO Office is in the top left corner, Product and Engineering are in its row, Quality & Security is in the bottom left.' };
  }
  return { icon, say: '', text: '' };
}

// Does she greet him now? near: his distance to her desk, last: when she greeted him (0 never), armed: he had been far away since.
function receptionShouldGreet(near, armed, last, now) {
  return armed && near <= RECEPTION_GREET_NEAR && (!(last > 0) || now - last >= RECEPTION_GREET_GAP_MS);
}
