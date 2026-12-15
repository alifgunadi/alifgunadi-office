'use strict';

// ---------- the right-click menu of the stage: orders for all the employees and a few shortcuts (pure, no DOM) ----------
// Who can be called, why an item is switched off, the one-line summary after a bulk order and where the menu sits are decided here, so they can be
// tested in Node. The runtime (the menu element, keyboard, walking) is in stage-menu.js. Local to the page: nothing goes to the server. It follows the
// rules of orders-logic.js (a desk that is working or waiting is never sent, so the picture never lies). Needs orders-logic.js (orderBlocked).

const STAGE_MENU_ITEMS = [
  { id: 'all-lounge', order: 'lounge', icon: '\u{1F6CB}', label: 'Pantry break for everyone' },
  { id: 'all-ceo', order: 'ceo', icon: '\u{1F3E2}', label: 'Call everyone to the CEO room' },
  { id: 'all-back', order: 'back', icon: '\u{1FA91}', label: 'Everyone back to their desks' },
  { id: 'main-ceo', order: '', icon: '\u{1F6B6}', label: 'Alif goes to the CEO room' },
  { id: 'main-pantry', order: '', icon: '☕', label: 'Alif takes a pantry break' },
];

const STAGE_MENU_STAGGER_MS = 140;  // the answers above the characters start this much apart, so they do not all pop up in the same frame
const STAGE_MENU_STAGGER_MAX = 8;   // ... for at most this many characters in a row

const stageMenuCount = (n) => Math.max(0, Math.floor(Number(n) || 0));
const stageMenuPeople = (n) => n + (n === 1 ? ' employee' : ' employees');

// Who a bulk order reaches. cands: [{ id, status, ordered, placeholder }] (status = state of the desk, ordered = already away on an order,
// placeholder = the "Guest" stand-in, which is not a character). Returns { send: [id], busy, total }: busy = left alone because it has real work.
function stageMenuPlan(orderId, cands) {
  const send = [];
  let busy = 0, total = 0;
  for (const c of Array.isArray(cands) ? cands : []) {
    if (!c || typeof c.id !== 'string' || c.placeholder) continue;
    total++;
    if (!orderBlocked(orderId, c.status, !!c.ordered)) send.push(c.id);
    else if (orderId !== 'back' && (c.status === 'working' || c.status === 'waiting')) busy++;
  }
  return { send, busy, total };
}

// Why an item does nothing right now ('' when it works). hasCeo: the CEO room and his desk exist in this layout. main (for his pantry break):
// { status: the state of his desk, lounge: the lounge and his desk exist, onBreak: he is on a pantry break or on his way to it }. Like the
// orders, the break waits while his desk has real work, so the picture never lies.
function stageMenuDisabled(itemId, cands, hasCeo, main) {
  const item = STAGE_MENU_ITEMS.find((i) => i.id === itemId);
  if (!item) return 'Unknown';
  if (itemId === 'main-pantry') {
    if (!main || !main.lounge) return 'No pantry';
    if (main.onBreak) return 'Already on a break';
    return orderBlocked('lounge', main.status, false);
  }
  if (!item.order) return hasCeo ? '' : 'No CEO room';
  const plan = stageMenuPlan(item.order, cands);
  if (plan.total === 0) return 'No employees yet';
  if (plan.send.length > 0) return '';
  return item.order === 'back' ? 'Nobody has been sent' : 'Everyone is busy';
}

// The line shown (toast, announcement, Chat tab) after a bulk order. r = { sent, busy, failed }.
function stageMenuSummary(orderId, r) {
  const sent = stageMenuCount(r && r.sent), busy = stageMenuCount(r && r.busy), failed = stageMenuCount(r && r.failed);
  if (orderId === 'back') return sent ? stageMenuPeople(sent) + ' back to their desks' : 'Nobody needs to go back';
  const where = orderId === 'ceo' ? 'to the CEO room' : 'to the pantry';
  const tail = (busy ? ', ' + busy + ' busy working' : '') + (failed ? ', ' + failed + ' found no way' : '');
  if (!sent) return 'Nobody could be called ' + where + tail;
  return stageMenuPeople(sent) + ' sent ' + where + tail;
}

// Which lounge slot he takes for a pantry break, or -1 when every one is taken. owners: the id of whoever has each slot (null = free),
// groups: the conversation groups (slot indices, CHAT_GROUPS in agents.js), partners: ids of the people in the lounge or on their way there,
// acts: the slots with something to do (the coffee machine, the TV, an arcade machine, a plant), start: where to start among them.
// With people there, the free slot of the group with the most of them, so he can talk with them; else something to do; else any free slot.
function stageMenuPantrySlot(owners, groups, partners, acts, start) {
  const own = Array.isArray(owners) ? owners : [], n = own.length, who = new Set(Array.isArray(partners) ? partners : []);
  const free = (i) => Number.isInteger(i) && i >= 0 && i < n && own[i] === null;
  let best = -1, most = 0;
  for (const g of Array.isArray(groups) ? groups : []) {
    const seat = g.find(free);
    if (seat === undefined) continue;
    const k = g.filter((i) => who.has(own[i])).length;
    if (k > most) { most = k; best = seat; }
  }
  if (best >= 0) return best;
  const s = Math.abs(Math.floor(Number(start) || 0)), list = (Array.isArray(acts) ? acts : []).filter(free);
  if (list.length) return list[s % list.length];
  for (let i = 0; i < n; i++) if (free((s + i) % n)) return (s + i) % n;
  return -1;
}

// Delay (ms) before the i-th answer shows; none with reduced motion.
function stageMenuStagger(i, reduced) {
  return reduced ? 0 : Math.min(stageMenuCount(i), STAGE_MENU_STAGGER_MAX) * STAGE_MENU_STAGGER_MS;
}

// Where the menu's top left goes inside the stage (box { w, h } = its size, bounds { bw, bh } = the usable area). It opens down and to the right
// of the pointer; when that would leave the area it opens to the other side of the pointer, and it is always kept `inset` from the edges.
function stageMenuPosition(o) {
  const n = (v) => (Number.isFinite(v) ? v : 0);
  const x = n(o.x), y = n(o.y), w = n(o.w), h = n(o.h), bw = n(o.bw), bh = n(o.bh), inset = n(o.inset);
  let px = x, py = y;
  if (px + w > bw - inset) px = x - w;
  if (py + h > bh - inset) py = y - h;
  return { x: Math.max(inset, Math.min(px, bw - w - inset)), y: Math.max(inset, Math.min(py, bh - h - inset)) };
}
