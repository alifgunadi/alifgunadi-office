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

// Why an item does nothing right now ('' when it works). hasCeo: the CEO room and his desk exist in this layout.
function stageMenuDisabled(itemId, cands, hasCeo) {
  const item = STAGE_MENU_ITEMS.find((i) => i.id === itemId);
  if (!item) return 'Unknown';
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
