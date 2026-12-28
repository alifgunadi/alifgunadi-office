'use strict';

// ---------- the agent cards: the Status list in the side panel, and the pop-up above the character ----------
// A click on a desk or a character (control.js), a chip of "Needs attention" (attention.js) or the keyboard list opens that agent's pop-up above its
// head (#agent-pop, popover.js) with the social actions and the orders (interact.js, orders.js); its row in the Status tab unfolds with what the agent
// did lately, but no tab comes forward and no sheet opens. One card is open at a time; none for AlifGunadi himself. The click also sends AlifGunadi
// there; the cards are only a view. Rules and numbers: agent-detail.js. Needs net.js's serverState, popover.js.
// Names kept from the floating card this replaced: openAgentCard, closeAgentCard, updateAgentCard, cardId.

const cardList = document.getElementById('agent-cards');
const cardPanel = document.getElementById('panel-status');
const agentPopEl = document.getElementById('agent-pop');
const agentPopDot = document.getElementById('agent-pop-dot');
const agentPopTitle = document.getElementById('agent-pop-title');
const agentPopBadge = document.getElementById('agent-pop-badge');
const CARD_BADGE = { working: 'running', waiting: 'waiting', done: 'done', idle: 'queued' };
const cardRows = new Map(); // desk id -> { li, head, dot, name, fullName, badge, preview, body, meta, log }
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
  const fullName = document.createElement('span'); fullName.className = 'sr-only'; // the whole name when the plaque shortens it
  text.append(name, fullName, preview);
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
  const log = document.createElement('ol'); log.className = 'agent-card-log'; log.setAttribute('aria-label', 'Recent activity');
  const go = document.createElement('button'); go.type = 'button'; go.className = 'btn btn--sm agent-row-go'; go.textContent = 'Open interaction';
  body.append(log, meta, go); // the design: what it did, then how long in this status, then the way into its pop-up
  li.append(head, body);
  head.addEventListener('click', () => { if (cardId === id) closeAgentCard(); else openAgentCard(id); });
  go.addEventListener('click', () => openAgentCard(id, true)); // focus goes into the pop-up above the character
  return { li, head, dot, name, fullName, badge, preview, body, meta, log };
}

// `fromKeyboard`: focus goes into the pop-up (and comes back when it closes); a mouse click does not take focus.
function openAgentCard(id, fromKeyboard) {
  if (!cardList || !agentPopEl || !id) return;
  if (typeof closePetCard === 'function') closePetCard(); // one card at a time
  if (typeof closeReceptionCard === 'function') closeReceptionCard();
  if (id === MAIN_ID || (deskMap.get(id) || {}).placeholder) { closeAgentCard(); return; } // nobody waves at himself, nobody sits at the empty "Guest" desk
  const wasOpen = cardId === id;
  cardId = id;
  updateAgentPop();
  if (!cardId) return; // the desk is gone
  openCharPop(agentPopEl, () => { const a = agents.get(id); return a && a.hitR; }, !!fromKeyboard);
  updateAgentCard();
  const row = !cardPanel.hidden && (cardRows.get(id) || {}).li; // the row unfolds in the Status list if that tab shows
  if (row && row.scrollIntoView) row.scrollIntoView({ block: 'nearest' });
  if (!wasOpen && typeof announce === 'function') announce((roleOf(id).label || id) + ' details opened');
}

function closeAgentCard() {
  if (!cardList) return;
  const row = cardId && cardRows.get(cardId);
  cardId = null;
  closeCharPop(agentPopEl);
  if (row) { row.body.classList.remove('is-opening'); row.body.hidden = true; row.head.setAttribute('aria-expanded', 'false'); row.li.classList.remove('is-open'); }
}

// The head of the pop-up: colour dot, name and status as the rows of the Status tab show them, and which orders can be given now (orders.js).
function updateAgentPop() {
  const desk = deskMap.get(cardId);
  if (!desk) { closeAgentCard(); return; }
  const role = roleOf(cardId), name = role.label || cardId, status = desk.status || 'idle', text = MAIN_STATE_TEXT[status] || status;
  if (agentPopTitle.textContent !== name) { agentPopTitle.textContent = name; agentPopEl.setAttribute('aria-label', 'Interact with ' + name); }
  if (agentPopDot.dataset.color !== role.color) { agentPopDot.dataset.color = role.color; agentPopDot.style.backgroundColor = role.color; }
  if (agentPopBadge.textContent !== text) agentPopBadge.textContent = text;
  agentPopBadge.className = 'badge badge--' + (CARD_BADGE[status] || 'queued');
  if (typeof updateOrderChips === 'function') updateOrderChips(cardId);
  if (typeof updateDuelChips === 'function') updateDuelChips(cardId);
  if (typeof updateRelationChip === 'function') updateRelationChip(cardId);
}

function fillCardRow(r, id, desk, d, role) {
  const full = role.label || id, plate = plaqueText(id, full); // the text of its plaque, as the rows of the design
  if (r.name.textContent !== plate) r.name.textContent = plate;
  const rest = plate === full ? '' : ', ' + full;
  if (r.fullName.textContent !== rest) r.fullName.textContent = rest;
  r.dot.style.backgroundColor = role.color;
  r.badge.textContent = MAIN_STATE_TEXT[d.status] || d.status;
  r.badge.className = 'badge badge--' + (CARD_BADGE[d.status] || 'queued');
  const last = d.recent[0];
  r.preview.textContent = last ? last.text : 'No activity yet';
  r.li.dataset.status = d.status;
}

// Called with every state update (net.js), every 5 s and when a card opens. While the Status tab is hidden nothing is built; selecting the tab calls it.
function updateAgentCard() {
  if (cardId && agentPopEl) updateAgentPop(); // the pop-up is kept up to date whatever tab shows
  if (!cardList || cardPanel.hidden) return;
  if (typeof renderRelationTop === 'function') renderRelationTop(); // does nothing unless the progress changed
  if (typeof renderDuelBoard === 'function') renderDuelBoard(); // the same for the duel record
  const now = Date.now(), log = serverState ? serverState.log : [];
  const ids = [];
  for (const [id, desk] of deskMap) {
    if (id === MAIN_ID || desk.placeholder) continue; // AlifGunadi has the card above the list; nobody sits at the empty "Guest" desk
    ids.push(id);
    let r = cardRows.get(id);
    if (!r) { r = makeCardRow(id); cardRows.set(id, r); }
    const role = roleOf(id), d = agentDetail(log, desk, id, now);
    fillCardRow(r, id, desk, d, role);
    const open = id === cardId;
    // a row that unfolds now grows open (app.css .agent-row-body.is-opening; with reduced motion it opens at once and fades in); later updates
    // of an open row leave it alone
    if (open && r.body.hidden) r.body.classList.add('is-opening');
    else if (!open) r.body.classList.remove('is-opening');
    r.li.classList.toggle('is-open', open);
    r.head.setAttribute('aria-expanded', String(open));
    r.body.hidden = !open;
    if (open) {
      const parts = [], state = MAIN_STATE_TEXT[d.status] || d.status;
      if (d.since) parts.push(state + (d.since === 'just now' ? ' just now' : ' for ' + d.since));
      if (d.counts.total) parts.push(d.counts.total + (d.counts.total === 1 ? ' activity' : ' activities'));
      if (d.counts.failures) parts.push(d.counts.failures + (d.counts.failures === 1 ? ' failure' : ' failures'));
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
  const heading = document.getElementById('agent-cards-heading');
  if (heading) heading.textContent = 'All agents (' + ids.length + ')';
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

if (cardList && agentPopEl) {
  document.getElementById('agent-pop-close').addEventListener('click', closeAgentCard);
  // once a row has grown open, bring the whole of it into view (openAgentCard could only see its folded size)
  cardList.addEventListener('animationend', (e) => {
    if (!e.target.classList.contains('is-opening')) return;
    e.target.classList.remove('is-opening');
    const li = e.target.parentElement;
    if (li && li.dataset.id === cardId && li.scrollIntoView) li.scrollIntoView({ block: 'nearest', behavior: reduced ? 'auto' : 'smooth' });
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cardId && !isTypingTarget(document.activeElement)) closeAgentCard(); });
  setInterval(() => { if (!document.hidden) updateAgentCard(); }, 5000); // "5 mnt" ages without new events
}
