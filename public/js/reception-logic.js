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
  { id: 'greet', label: 'Sapa', icon: '\u{1F44B}' },
  { id: 'status', label: 'Status kantor', icon: '\u{1F4CB}' },
  { id: 'attention', label: 'Butuh perhatian', icon: '\u{1F514}' },
  { id: 'guests', label: 'Ada tamu?', icon: '\u{1F9D1}' },
  { id: 'time', label: 'Jam berapa?', icon: '\u{1F552}' },
  { id: 'directions', label: 'Arah ruangan', icon: '\u{1F9ED}' },
];

function receptionActionById(id) {
  return RECEPTION_ACTIONS.find((a) => a.id === id) || null;
}

function receptionReady(last, now) {
  return !(last > 0) || now - last >= RECEPTION_COOLDOWN_MS;
}

const pad2 = (n) => String(n).padStart(2, '0');

// Selamat pagi / siang / sore / malam for an hour 0-23.
function receptionGreeting(hour) {
  const h = Number.isFinite(hour) ? hour : 12;
  if (h >= 4 && h < 11) return 'Selamat pagi';
  if (h >= 11 && h < 15) return 'Selamat siang';
  if (h >= 15 && h < 18) return 'Selamat sore';
  return 'Selamat malam';
}

const names = (list, max = 4) => {
  const ls = list.map((d) => d.label);
  return ls.length > max ? ls.slice(0, max).join(', ') + ' dan ' + (ls.length - max) + ' lagi' : ls.join(', ');
};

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
    const lines = [[g + '!', g + ', Pak Alif! Selamat datang di AlifGunadi Office. Ada yang bisa saya bantu?'],
      ['Ada yang dibantu?', g + '! Silakan, ada yang bisa saya bantu hari ini?'],
      ['Halo, Pak Alif!', 'Halo, selamat datang di AlifGunadi Office! Tanya saja kalau butuh sesuatu.']];
    const l = lines[Math.abs(count | 0) % lines.length];
    return { icon, say: l[0], text: l[1] };
  }
  if (actionId === 'status') {
    const working = agents.filter((d) => d.status === 'working'), waiting = agents.filter((d) => d.status === 'waiting');
    const idle = agents.length - working.length - waiting.length;
    const say = working.length + ' aktif, ' + waiting.length + ' tunggu';
    let text = 'Saat ini ' + working.length + ' dari ' + agents.length + ' agen sedang bekerja, ' + waiting.length + ' menunggu, ' + idle + ' santai.';
    if (working.length) text += ' Yang bekerja: ' + names(working) + '.';
    return { icon, say, text };
  }
  if (actionId === 'attention') {
    const waiting = agents.filter((d) => d.status === 'waiting');
    if (!waiting.length) return { icon, say: 'Semua aman, Pak', text: 'Tidak ada agen yang menunggu. Semua aman, Pak.' };
    return { icon, say: waiting.length + ' agen menunggu', text: waiting.length + ' agen menunggu: ' + names(waiting) + '. Mohon dicek, Pak.' };
  }
  if (actionId === 'guests') {
    if (!guests.length) return { icon, say: 'Belum ada tamu', text: 'Belum ada tamu yang datang. Ruang Guests masih kosong.' };
    return { icon, say: 'Ada ' + guests.length + ' tamu', text: 'Ada ' + guests.length + ' tamu di ruang Guests: ' + names(guests) + '.' };
  }
  if (actionId === 'time') {
    const hm = pad2(now.getHours()) + '.' + pad2(now.getMinutes());
    const days = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
    return { icon, say: 'Jam ' + hm, text: 'Sekarang jam ' + hm + ', hari ' + days[now.getDay()] + '.' };
  }
  if (actionId === 'directions') {
    return { icon, say: 'Arah di kartu ya', text: 'Lounge & Pantry ada di sebelah kiri ruang Guests. CEO Office di pojok kiri atas, Product dan Engineering di barisnya, Quality & Security di kiri bawah.' };
  }
  return { icon, say: '', text: '' };
}

// Does she greet him now? near: his distance to her desk, last: when she greeted him (0 never), armed: he had been far away since.
function receptionShouldGreet(near, armed, last, now) {
  return armed && near <= RECEPTION_GREET_NEAR && (!(last > 0) || now - last >= RECEPTION_GREET_GAP_MS);
}
