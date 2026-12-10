'use strict';

// ---------- the agent card: click a desk to see what that agent did lately ----------
// The click also sends AlifGunadi there (control.js); this card is only a view. Rules and numbers: agent-detail.js. Needs net.js's serverState.

const cardEl = document.getElementById('agent-card');
const cardTitle = document.getElementById('agent-card-title');
const cardDot = document.getElementById('agent-card-dot');
const cardStatus = document.getElementById('agent-card-status');
const cardMeta = document.getElementById('agent-card-meta');
const cardLog = document.getElementById('agent-card-log');
const cardEmpty = document.getElementById('agent-card-empty');
const cardActions = document.getElementById('agent-card-actions');
const CARD_BADGE = { working: 'running', waiting: 'waiting', done: 'done', idle: 'queued' };
let cardId = null;

function openAgentCard(id) {
  if (!cardEl || !id) return;
  if (typeof closePetCard === 'function') closePetCard(); // one card at a time in that corner
  const wasOpen = cardId === id && !cardEl.hidden;
  cardId = id;
  cardEl.hidden = false;
  updateAgentCard();
  if (!wasOpen && typeof announce === 'function') announce('Detail ' + (roleOf(id).label || id) + ' dibuka');
}

function closeAgentCard() {
  if (!cardEl) return;
  const hadFocus = cardEl.contains(document.activeElement);
  cardId = null;
  cardEl.hidden = true;
  if (hadFocus) { const stage = document.querySelector('.stage'); if (stage) stage.focus(); } // do not leave the focus on a hidden button
}

// Called with every state update (net.js) and when the card opens.
function updateAgentCard() {
  if (!cardEl || !cardId) return;
  const desk = deskMap.get(cardId);
  if (!desk) { closeAgentCard(); return; } // a guest that has left
  const role = roleOf(cardId), d = agentDetail(serverState ? serverState.log : [], desk, cardId, Date.now());
  cardTitle.textContent = role.label || cardId;
  if (cardActions) cardActions.hidden = cardId === MAIN_ID; // nobody waves at himself
  if (typeof updateOrderChips === 'function') updateOrderChips(cardId); // which orders can be given to this one now (orders.js)
  cardDot.style.backgroundColor = role.color;
  cardStatus.textContent = MAIN_STATE_TEXT[d.status] || d.status;
  cardStatus.className = 'badge badge--' + (CARD_BADGE[d.status] || 'queued');
  const parts = [];
  if (d.since) parts.push('Status ' + d.since + ' lalu');
  if (d.counts.total) parts.push(d.counts.total + ' aktivitas' + (d.counts.failures ? ', ' + d.counts.failures + ' gagal' : ''));
  cardMeta.textContent = parts.join(' · ');
  cardLog.textContent = '';
  for (const e of d.recent) {
    const li = document.createElement('li');
    const ago = document.createElement('span');
    ago.className = 'agent-card-ago';
    ago.textContent = e.ago;
    const text = document.createElement('span');
    text.textContent = e.text;
    li.append(ago, text);
    cardLog.append(li);
  }
  cardEmpty.hidden = d.recent.length > 0;
}

if (cardEl) {
  document.getElementById('agent-card-close').addEventListener('click', closeAgentCard);
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cardId && !isTypingTarget(document.activeElement)) closeAgentCard(); });
  setInterval(() => { if (cardId && !document.hidden) updateAgentCard(); }, 5000); // "5 mnt" ages without new events
}
