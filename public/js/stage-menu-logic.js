'use strict';

// ---------- the right-click menu of the stage: orders for all the employees and a few shortcuts (pure, no DOM) ----------
// Who can be called, why an item is switched off, the one-line summary after a bulk order and where the menu sits are decided here, so they can be
// tested in Node. The runtime (the menu element, keyboard, walking) is in stage-menu.js. Local to the page: nothing goes to the server. It follows the
// rules of orders-logic.js (a desk that is working or waiting is never sent, so the picture never lies). Needs orders-logic.js (orderBlocked).

const STAGE_MENU_ITEMS = [
  { id: 'all-lounge', order: 'lounge', icon: '\u{1F6CB}', label: 'Panggil semua istirahat ke pantry' },
  { id: 'all-ceo', order: 'ceo', icon: '\u{1F3E2}', label: 'Panggil semua ke ruang CEO' },
  { id: 'main-ceo', order: '', icon: '\u{1F6B6}', label: 'Alif masuk ke ruang CEO' },
  { id: 'all-back', order: 'back', icon: '\u{1FA91}', label: 'Semua balik ke meja' },
];

const STAGE_MENU_STAGGER_MS = 140;  // the answers above the characters start this much apart, so they do not all pop up in the same frame
const STAGE_MENU_STAGGER_MAX = 8;   // ... for at most this many characters in a row

const stageMenuCount = (n) => Math.max(0, Math.floor(Number(n) || 0));

// Who a bulk order reaches. cands: [{ id, status, ordered, placeholder }] (status = state of the desk, ordered = already away on an order,
// placeholder = the "Tamu" stand-in, which is not a character). Returns { send: [id], busy, total }: busy = left alone because it has real work.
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
  if (!item) return 'Tidak dikenal';
  if (!item.order) return hasCeo ? '' : 'Ruang CEO tidak ada';
  const plan = stageMenuPlan(item.order, cands);
  if (plan.total === 0) return 'Belum ada karyawan';
  if (plan.send.length > 0) return '';
  return item.order === 'back' ? 'Belum ada yang disuruh' : 'Semua lagi kerja';
}

// The line shown (toast, announcement, Obrolan tab) after a bulk order. r = { sent, busy, failed }.
function stageMenuSummary(orderId, r) {
  const sent = stageMenuCount(r && r.sent), busy = stageMenuCount(r && r.busy), failed = stageMenuCount(r && r.failed);
  if (orderId === 'back') return sent ? sent + ' karyawan balik ke meja' : 'Tidak ada yang perlu disuruh balik';
  const where = orderId === 'ceo' ? 'ke ruang CEO' : 'ke pantry';
  const tail = (busy ? ', ' + busy + ' lagi kerja' : '') + (failed ? ', ' + failed + ' tidak kebagian jalan' : '');
  if (!sent) return 'Belum ada yang bisa dipanggil ' + where + tail;
  return sent + ' karyawan ' + where + tail;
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
