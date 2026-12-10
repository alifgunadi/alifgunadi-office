'use strict';

// ---------- the agent cards: one card per agent in the Status tab of the side panel ----------
// A click on a desk (control.js), a chip of "Butuh perhatian" (attention.js) or the keyboard list opens that agent's card: the Status tab comes forward,
// the card unfolds and shows what the agent did lately, with the social actions and the orders (interact.js, orders.js) inside it. One card is open at a
// time. The click also sends AlifGunadi there; the cards are only a view. Rules and numbers: agent-detail.js. Needs net.js's serverState.
// Names kept from the floating card this replaced: openAgentCard, closeAgentCard, updateAgentCard, cardId.

const cardList = document.getElementById('agent-cards');
const cardPanel = document.getElementById('panel-status');
const cardActions = document.getElementById('agent-card-actions');
const cardHolder = document.getElementById('agent-actions-holder');
const meCardEl = document.getElementById('me-card');
const CARD_BADGE = { working: 'running', waiting: 'waiting', done: 'done', idle: 'queued' };
const cardRows = new Map(); // desk id -> { li, head, dot, name, badge, preview, body, meta, log, open }
let cardId = null;

function makeCardRow(id) {
  const li = document.createElement('li');
  li.className = 'agent-row';
  li.dataset.id = id;
  const head = document.createElement('button');
  head.type = 'button';
  head.className = 'agent-row-head';
  head.setAttribute('aria-expanded', 'false');
  head.id = 'agent-row-head-' + id;
  const dot = document.createElement('span'); dot.className = 'agent-card-dot'; dot.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span'); text.className = 'agent-row-text';
  const name = document.createElement('span'); name.className = 'agent-row-name';
  const preview = document.createElement('span'); preview.className = 'agent-row-preview';
  text.append(name, preview);
  const badge = document.createElement('span'); badge.className = 'badge';
  const chevron = document.createElement('span'); chevron.className = 'agent-row-chevron'; chevron.setAttribute('aria-hidden', 'true');
  head.append(dot, text, badge, chevron);
  const body = document.createElement('div');
  body.className = 'agent-row-body';
  body.id = 'agent-row-body-' + id;
  body.hidden = true;
  body.setAttribute('role', 'region');
  body.setAttribute('aria-labelledby', head.id);
  head.setAttribute('aria-controls', body.id);
  const meta = document.createElement('p'); meta.className = 'agent-card-meta';
  const log = document.createElement('ol'); log.className = 'agent-card-log'; log.setAttribute('aria-label', 'Aktivitas terakhir');
  body.append(meta, log);
  li.append(head, body);
  head.addEventListener('click', () => { if (cardId === id) closeAgentCard(); else openAgentCard(id); });
  return { li, head, dot, name, badge, preview, body, meta, log };
}

function openAgentCard(id) {
  if (!cardList || !id) return;
  if (typeof closePetCard === 'function') closePetCard(); // one card at a time
  if (typeof closeReceptionCard === 'function') closeReceptionCard();
  const wasOpen = cardId === id;
  cardId = id;
  if (typeof selectTab === 'function') selectTab(document.getElementById('tab-status'), false); // the Status tab comes forward
  if (typeof setSheet === 'function' && typeof mqPhone !== 'undefined' && mqPhone.matches) setSheet(true); // on a phone the sheet opens
  updateAgentCard();
  const target = id === MAIN_ID ? meCardEl : (cardRows.get(id) || {}).li;
  if (target && target.scrollIntoView) target.scrollIntoView({ block: 'nearest' });
  if (!wasOpen && typeof announce === 'function') announce('Detail ' + (roleOf(id).label || id) + ' dibuka');
}

function closeAgentCard() {
  if (!cardList) return;
  const hadFocus = cardPanel.contains(document.activeElement) && cardId && cardRows.has(cardId) && cardRows.get(cardId).body.contains(document.activeElement);
  const row = cardId && cardRows.get(cardId);
  cardId = null;
  if (cardActions && cardHolder) cardHolder.append(cardActions); // park the buttons while no card is open
  if (row) { row.body.hidden = true; row.head.setAttribute('aria-expanded', 'false'); row.li.classList.remove('is-open'); if (hadFocus) row.head.focus(); }
}

function fillCardRow(r, id, desk, d, role) {
  r.name.textContent = role.label || id;
  r.dot.style.backgroundColor = role.color;
  r.badge.textContent = MAIN_STATE_TEXT[d.status] || d.status;
  r.badge.className = 'badge badge--' + (CARD_BADGE[d.status] || 'queued');
  const last = d.recent[0];
  r.preview.textContent = last ? last.text : 'Belum ada aktivitas';
  r.li.dataset.status = d.status;
}

// Called with every state update (net.js), every 5 s and when a card opens. While the Status tab is hidden nothing is built; selecting the tab calls it.
function updateAgentCard() {
  if (!cardList || cardPanel.hidden) return;
  const now = Date.now(), log = serverState ? serverState.log : [];
  const ids = [];
  for (const [id, desk] of deskMap) {
    if (id === MAIN_ID) continue; // AlifGunadi has the card above the list
    ids.push(id);
    let r = cardRows.get(id);
    if (!r) { r = makeCardRow(id); cardRows.set(id, r); }
    const role = roleOf(id), d = agentDetail(log, desk, id, now);
    fillCardRow(r, id, desk, d, role);
    const open = id === cardId;
    r.li.classList.toggle('is-open', open);
    r.head.setAttribute('aria-expanded', String(open));
    r.body.hidden = !open;
    if (open) {
      const parts = [];
      if (d.since) parts.push('Status ' + d.since + ' lalu');
      if (d.counts.total) parts.push(d.counts.total + ' aktivitas' + (d.counts.failures ? ', ' + d.counts.failures + ' gagal' : ''));
      r.meta.textContent = parts.join(' · ');
      r.meta.hidden = !parts.length;
      r.log.textContent = '';
      for (const e of d.recent) {
        const li = document.createElement('li');
        const ago = document.createElement('span'); ago.className = 'agent-card-ago'; ago.textContent = e.ago;
        const text = document.createElement('span'); text.textContent = e.text;
        li.append(ago, text);
        r.log.append(li);
      }
      r.log.hidden = !d.recent.length;
      if (cardActions && cardActions.parentNode !== r.body) r.body.append(cardActions);
      if (cardActions) cardActions.hidden = false;
      if (typeof updateOrderChips === 'function') updateOrderChips(id); // which orders can be given to this one now (orders.js)
    }
  }
  // keep the rows in desk order and drop the ones of guests that have left
  for (const [id, r] of cardRows) {
    if (!ids.includes(id)) {
      if (id === cardId) closeAgentCard();
      r.li.remove(); cardRows.delete(id);
    }
  }
  let prev = null;
  for (const id of ids) {
    const li = cardRows.get(id).li;
    if (li.parentNode !== cardList || (prev ? prev.nextSibling : cardList.firstChild) !== li) cardList.insertBefore(li, prev ? prev.nextSibling : cardList.firstChild);
    prev = li;
  }
  if (cardId === MAIN_ID && cardActions && cardHolder) cardHolder.append(cardActions); // nobody waves at himself
  const heading = document.getElementById('agent-cards-heading');
  if (heading) heading.textContent = 'Semua agent (' + ids.length + ')';
}

// The three groups of actions are tabs: one row of chips is visible at a time, so an open card stays short.
const cardTabs = [...document.querySelectorAll('.agent-card-tab')];
function selectCardTab(tab, focus) {
  for (const t of cardTabs) {
    const on = t === tab;
    t.setAttribute('aria-selected', String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute('aria-controls')).hidden = !on;
  }
  if (focus) tab.focus();
}
for (const t of cardTabs) {
  t.addEventListener('click', () => selectCardTab(t, false));
  t.addEventListener('keydown', (e) => {
    const i = cardTabs.indexOf(t);
    const next = e.key === 'ArrowRight' ? cardTabs[(i + 1) % cardTabs.length] : e.key === 'ArrowLeft' ? cardTabs[(i + cardTabs.length - 1) % cardTabs.length] : e.key === 'Home' ? cardTabs[0] : e.key === 'End' ? cardTabs[cardTabs.length - 1] : null;
    if (next) { e.preventDefault(); selectCardTab(next, true); }
  });
}

if (cardList) {
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cardId && !isTypingTarget(document.activeElement)) closeAgentCard(); });
  setInterval(() => { if (!document.hidden) updateAgentCard(); }, 5000); // "5 mnt" ages without new events
}
