'use strict';

// ---------- "Chat" tab of the side panel: the transcript of what he and the characters say to each other ----------
// Every place that already knows both sides of a local exchange calls logChat(): the social actions (interact.js), the orders (orders.js), the
// receptionist (reception.js) and the dragon (pet-care.js). The DOM is only touched when a line is added (appended; the oldest line goes when
// there are more than CHATLOG_MAX), never per frame, and nothing here asks for a redraw of the canvas. The page announces these actions itself
// (announce()), so the list is a log with aria-live off. Memory only: a reload starts empty. Rules and model: chatlog-logic.js.
// Needs core.js (nameOf, roleOf), chrome.js (the tab), chatlog-logic.js.

const chatLog = makeChatLog(CHATLOG_MAX);
const chatLogEl = document.getElementById('chat-log');
const chatEmptyEl = document.getElementById('chat-empty');
const chatClearEl = document.getElementById('chat-clear');
const CHATLOG_NEAR_PX = 48;           // the list follows new lines only while it is scrolled to within this distance of the bottom
const chatPanelEl = document.getElementById('panel-chat');
let chatLines = 0;                    // lines in the DOM

function chatSpeaker(id) {
  return chatSpeakerLabel(id, nameOf);
}

function chatBuildLine(e) {
  const mine = e.from === CHATLOG_MAIN;
  const line = document.createElement('div');
  line.className = 'chat-line ' + (mine ? 'chat-line--me' : 'chat-line--them');
  line.dataset.kind = e.kind;
  const meta = document.createElement('div');
  meta.className = 'chat-meta';
  const who = document.createElement('span');
  who.className = 'chat-who';
  who.textContent = chatSpeaker(e.from);
  const time = document.createElement('span');
  time.className = 'chat-time';
  time.textContent = chatClock(e.t);
  meta.append(who, time);
  const text = document.createElement('div');
  text.className = 'chat-text';
  text.textContent = e.text;
  line.append(meta, text);
  return line;
}

function chatAppend(e) {
  const key = chatPairKey(e.from, e.to);
  let turn = chatLogEl.lastElementChild;
  if (!turn || turn.dataset.pair !== key) {
    turn = document.createElement('div');
    turn.className = 'chat-turn';
    turn.dataset.pair = key;
    turn.setAttribute('role', 'group');
    turn.setAttribute('aria-label', 'Chat between ' + chatSpeaker(e.from) + ' and ' + chatSpeaker(e.to));
    chatLogEl.append(turn);
  }
  const line = chatBuildLine(e);
  // a new bubble pops up from its speaker's side while the tab shows (app.css .chat-line.is-new); scale only, so the list never grows from it;
  // with reduced motion it only fades in
  if (chatPanelEl && !chatPanelEl.hidden) line.classList.add('is-new');
  turn.append(line);
  chatLines++;
  while (chatLines > CHATLOG_MAX) {
    const first = chatLogEl.firstElementChild;
    const old = first && first.querySelector('.chat-line');
    if (!old) break;
    old.remove();
    chatLines--;
    if (!first.querySelector('.chat-line')) first.remove();
  }
}

function chatSyncEmpty() {
  chatEmptyEl.hidden = chatLines > 0;
  chatClearEl.disabled = chatLines === 0;
}

// Write down one line. from and to are 'main', a desk id, 'pet' or 'reception'; kind is 'action', 'order', 'question' or 'reply'.
function logChat(from, to, kind, text) {
  const e = chatLog.add({ t: Date.now(), from, to, kind, text });
  if (!e || !chatLogEl || !chatEmptyEl || !chatClearEl) return;
  const stick = chatLogEl.scrollHeight - chatLogEl.scrollTop - chatLogEl.clientHeight <= CHATLOG_NEAR_PX; // true as well while the tab is hidden (nothing to measure)
  chatAppend(e);
  chatSyncEmpty();
  if (stick) chatLogEl.scrollTop = chatLogEl.scrollHeight;
}

// The tab came forward (chrome.js selectTab): it could not be measured while hidden, so go to the newest line.
function onChatTabShown() {
  if (chatLogEl) chatLogEl.scrollTop = chatLogEl.scrollHeight;
}

if (chatLogEl && chatEmptyEl && chatClearEl) {
  chatClearEl.addEventListener('click', () => {
    chatLog.clear();
    chatLogEl.textContent = '';
    chatLines = 0;
    chatSyncEmpty();
    chatLogEl.focus(); // the button is disabled now: keep the keyboard focus in the panel
  });
  chatLogEl.addEventListener('animationend', (e) => e.target.classList.remove('is-new')); // a later tab switch must not replay it
  chatSyncEmpty();
}
