'use strict';

// ---------- the conversation log between AlifGunadi and the other characters (pure, no DOM) ----------
// What the page already says between him and a character (the social actions, the orders, the receptionist, the dragon) is also written down
// here, so the "Obrolan" tab of the side panel can show it as a transcript. Memory only, nothing is sent to the server. The runtime (the tab,
// the DOM) is in chatlog.js. An entry is { t (ms since epoch), from, to, kind: 'action' | 'order' | 'question' | 'reply', text }, where from and
// to are 'main', a desk id, 'pet' or 'reception'.

const CHATLOG_MAX = 200;           // entries kept
const CHATLOG_TEXT_MAX = 240;      // characters kept of one line
const CHATLOG_COALESCE_MS = 1000;  // the same line twice in a row within this time is kept once
const CHATLOG_KINDS = ['action', 'order', 'question', 'reply'];
const CHATLOG_MAIN = 'main', CHATLOG_PET = 'pet', CHATLOG_RECEPTION = 'reception';
const CHATLOG_PET_LABEL = 'Dragon', CHATLOG_RECEPTION_LABEL = 'Resepsionis';

// One line of text: whitespace collapsed, trimmed and cut to CHATLOG_TEXT_MAX characters ('' for anything that is not text).
function chatCleanText(text) {
  if (typeof text !== 'string' && typeof text !== 'number') return '';
  const s = String(text).replace(/\s+/g, ' ').trim();
  const chars = Array.from(s);
  return chars.length > CHATLOG_TEXT_MAX ? chars.slice(0, CHATLOG_TEXT_MAX - 1).join('') + '…' : s;
}

// An entry as it is stored, or null when it is not one (no text, no speaker).
function chatNormalize(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const text = chatCleanText(entry.text);
  const from = typeof entry.from === 'string' ? entry.from : '', to = typeof entry.to === 'string' ? entry.to : '';
  if (!text || !from || !to) return null;
  const t = Number.isFinite(entry.t) ? entry.t : Date.now();
  return { t, from, to, kind: CHATLOG_KINDS.includes(entry.kind) ? entry.kind : 'action', text };
}

// The log: add() returns the stored entry, or null when it was ignored or merged into the previous one.
function makeChatLog(max) {
  const cap = Number.isFinite(max) && max >= 1 ? Math.floor(max) : CHATLOG_MAX;
  let items = [];
  return {
    add(entry) {
      const e = chatNormalize(entry);
      if (!e) return null;
      const last = items[items.length - 1];
      if (last && last.from === e.from && last.to === e.to && last.kind === e.kind && last.text === e.text && Math.abs(e.t - last.t) <= CHATLOG_COALESCE_MS) return null;
      items.push(e);
      if (items.length > cap) items = items.slice(items.length - cap);
      return e;
    },
    list() { return items.slice(); },
    clear() { items = []; },
  };
}

// The same two parties whichever way round: 'main|lead-ui' for a question and for its answer.
function chatPairKey(a, b) {
  return [String(a), String(b)].sort().join('|');
}

// Consecutive entries between the same two parties form one turn: [{ key, a, b, entries, t0, t1 }, ...] (a is the first speaker of the turn).
function chatGroupTurns(entries) {
  const turns = [];
  for (const e of entries || []) {
    if (!e) continue;
    const key = chatPairKey(e.from, e.to), last = turns[turns.length - 1];
    if (last && last.key === key) { last.entries.push(e); last.t1 = e.t; continue; }
    turns.push({ key, a: e.from, b: e.to, entries: [e], t0: e.t, t1: e.t });
  }
  return turns;
}

// Local time as HH:MM ('--:--' for something that is not a time).
function chatClock(t) {
  const d = new Date(t);
  if (!Number.isFinite(d.getTime())) return '--:--';
  return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
}

// The name shown for a speaker. `resolve` gives the label of a desk id (nameOf in core.js); the receptionist and the dragon have fixed labels.
function chatSpeakerLabel(id, resolve) {
  if (id === CHATLOG_RECEPTION) return CHATLOG_RECEPTION_LABEL;
  if (id === CHATLOG_PET) return CHATLOG_PET_LABEL;
  const name = typeof resolve === 'function' ? resolve(id) : '';
  return name ? String(name) : String(id);
}
