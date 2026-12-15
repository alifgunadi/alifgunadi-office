'use strict';

// ---------- the right-click menu of the stage ----------
// A right click (the contextmenu event on the stage; the browser's own menu stays everywhere else) or Shift+F10 / the menu key with the stage focused
// opens #stage-menu at the pointer: orders for all the employees (the lounge/pantry, the CEO room, back to the desks), AlifGunadi into the CEO room or on a
// pantry break, and
// one item for what is under the pointer ("Walk here" on the floor, the character's pop-up on a desk or a character). Which characters can be sent,
// the texts and the place of the menu are the pure stage-menu-logic.js (tested in Node); the orders themselves are the machinery of orders.js
// (orderLounge, orderCeo, orderGoBack: a desk that is working or waiting is never sent) and control.js (sendMain). Local to the page: nothing goes to
// the server and no status changes. Perf: the element and its items are built once; nothing runs per frame and nothing runs while it is closed except
// four listeners that return at once. Opening reads the size of the menu and of the stage once; there is no timer except the one redraw that
// the answers above the characters need (like orderTo). Needs control.js, popover.js (popWrap, POP_INSET, POP_SB), orders.js, interact.js (emotes).

const stageMenuEl = document.getElementById('stage-menu');
const stageMenu = { open: false, opener: null, act: null, fromKeyboard: false, keyAt: -1e9, ctxItem: null, ctxSep: null, items: new Map() };

function stageMenuMakeItem(act, icon) {
  const li = document.createElement('li');
  li.setAttribute('role', 'none');
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'menu-item'; b.setAttribute('role', 'menuitem'); b.dataset.act = act;
  const ic = document.createElement('span');
  ic.className = 'stage-menu-icon'; ic.setAttribute('aria-hidden', 'true'); ic.textContent = icon;
  const tx = document.createElement('span');
  tx.className = 'stage-menu-text';
  const label = document.createElement('span');
  const why = document.createElement('span');
  why.className = 'stage-menu-why'; why.hidden = true;
  tx.append(label, why);
  b.append(ic, tx);
  li.append(b);
  return { li, b, ic, label, why };
}

// Text, icon and on/off state of an item. A switched-off item stays focusable (aria-disabled) so a screen reader can read why.
function stageMenuSet(it, label, why, icon) {
  if (icon) it.ic.textContent = icon;
  it.label.textContent = label;
  it.why.textContent = why;
  it.why.hidden = !why;
  if (why) it.b.setAttribute('aria-disabled', 'true'); else it.b.removeAttribute('aria-disabled');
  it.b.setAttribute('aria-label', label + (why ? ' (' + why + ')' : ''));
}

(function buildStageMenu() {
  if (!stageMenuEl) return;
  stageMenu.ctxItem = stageMenuMakeItem('ctx', '');
  stageMenu.ctxSep = document.createElement('li');
  stageMenu.ctxSep.setAttribute('role', 'separator'); stageMenu.ctxSep.className = 'stage-menu-sep';
  for (const d of STAGE_MENU_ITEMS) {
    const it = stageMenuMakeItem(d.id, d.icon);
    stageMenu.items.set(d.id, it);
    stageMenuSet(it, d.label, '', d.icon);
    stageMenuEl.append(it.li);
  }
  stageMenuEl.append(stageMenu.ctxSep, stageMenu.ctxItem.li); // the design: the item for what is under the pointer comes last
})();

// ---- what can be done right now

// Every character the orders reach: the employees (guests too), not AlifGunadi and not the "Guest" stand-in (the plan leaves that one out).
function stageMenuCands() {
  const out = [];
  if (!layout) return out;
  for (const a of agents.values()) {
    if (a.id === MAIN_ID || !layout.byId.get(a.id)) continue;
    const d = deskMap.get(a.id) || {};
    out.push({ id: a.id, status: statusOf(a), ordered: agentOrdered(a) && !(a.man && a.man.mode === 'returning'), placeholder: !!d.placeholder });
  }
  return out;
}

const stageMenuHasCeo = () => !!layout && !!orderZone('trainer') && !!layout.byId.get(MAIN_ID);

// One bulk order. Reuses the single-character machinery of orders.js; the toast, the announcement and one line in the Chat tab replace the
// per-character ones of orderTo (that would be 10+ lines and as many announcements). No relationship points: they are for single orders.
function stageMenuOrderAll(orderId) {
  const plan = stageMenuPlan(orderId, stageMenuCands()), ord = orderById(orderId), now = performance.now();
  let sent = 0, failed = 0;
  for (const id of plan.send) {
    const a = agents.get(id);
    if (!a || !ord) continue;
    let ok = true;
    if (orderId === 'back') orderGoBack(a, now);
    else if (orderId === 'lounge') ok = orderLounge(a, now);
    else ok = orderCeo(a, now);
    if (!ok) { failed++; continue; }
    emotes.set(id, { icon: ord.icon, text: '', t0: now + stageMenuStagger(sent, reduced), ttl: EMOTE_MS });
    sent++;
  }
  const text = stageMenuSummary(orderId, { sent, busy: plan.busy, failed });
  showToast(text);
  announce(text);
  if (sent && ord) {
    logChat(MAIN_ID, MAIN_ID, 'order', ord.icon + ' ' + text);
    emotes.set(MAIN_ID, { icon: ord.icon, text: '', t0: now, ttl: 1800 });
    setTimeout(requestRender, stageMenuStagger(sent, reduced) + EMOTE_MS + 500); // clears the last answer when nothing else is redrawing
  }
  requestRender();
}

// He walks into his own CEO room: a free place there, the nearest one to him.
function stageMenuMainToCeo() {
  const z = orderZone('trainer'), p = layout && layout.byId.get(MAIN_ID), a = mainAgent();
  if (!z || !p || !a) return showToast(NO_ROUTE_TEXT);
  const spots = orderSpots(layoutNav(layout), deskFront(p), [z.x, z.y, z.x + z.w, z.y + z.h], takenSpots(null), a);
  for (let i = 0; i < Math.min(spots.length, 4); i++) {
    if (sendMain('point', spots[i][0], spots[i][1])) { announce('AlifGunadi goes to the CEO room'); return; }
  }
  showToast(NO_ROUTE_TEXT);
}

// ---- his pantry break: he walks to a free place in the lounge (beside the people there, so he can talk with them, else the coffee machine, the TV,
// an arcade machine or a plant: stageMenuPantrySlot) and takes it like anybody on a break: the ordinary lounge state of agents.js with a.order of kind
// 'pantry' for ORDER_LOUNGE_MS. So he sits or does what the place is for, moves to another place now and then while nobody is there to talk with,
// talks with the person near him (updatePantryTalk, interact.js) and goes back to his desk when the break is over or work arrives. Any other walk
// ends it (beginManual clears a.order).
let pantryBreaks = 0;

// His state for the menu item (stageMenuDisabled).
function stageMenuMainState() {
  const a = mainAgent(), m = a && a.man;
  return {
    status: a ? statusOf(a) : 'idle',
    lounge: !!(a && layout && layout.lounge && layout.byId.get(MAIN_ID)),
    onBreak: !!a && (!!(a.order && a.order.kind === 'pantry') || !!(m && m.mode === 'walking' && m.target && m.target.kind === 'pantry')),
  };
}

function pantrySlotFor(a) {
  const S = layout.lounge.slots, n = S.length;
  if (slotOwner.length !== n) slotOwner = new Array(n).fill(null); // as assignSlot (agents.js)
  const partners = [];
  for (const o of agents.values()) if (o !== a && o.slot >= 0 && !o.man) partners.push(o.id);
  const acts = [];
  S.forEach((s, i) => { if (/^(coffee|watch|game|stretch)$/.test(s.anim || '')) acts.push(i); });
  return stageMenuPantrySlot(slotOwner.map((id) => (id === a.id ? null : id)), CHAT_GROUPS, partners, acts, hashStr(MAIN_ID) + pantryBreaks);
}

function pantryBreakStart(a, now) {
  a.hold = 0;
  a.order = { kind: 'pantry', until: now + ORDER_LOUNGE_MS, talkAt: now + PANTRY_TALK_FIRST_MS, talks: 0, seed: pantryBreaks };
}

// He reaches the place picked for him (finishWalk, control.js) and takes it. Returns false when there is no free place any more (he stands where he is).
function pantryArrive(a, idx) {
  const S = layout.lounge && layout.lounge.slots, now = performance.now();
  if (!S) return false;
  if (slotOwner.length !== S.length) slotOwner = new Array(S.length).fill(null);
  if (!(idx >= 0 && idx < S.length) || (slotOwner[idx] !== null && slotOwner[idx] !== a.id)) idx = pantrySlotFor(a); // taken while he walked: the next best place
  if (idx < 0) return false;
  releaseSlot(a);
  slotOwner[idx] = a.id; a.slot = idx;
  if (!buildRoute(a, S[idx])) { releaseSlot(a); return false; } // the route from his desk: the way back when the break is over
  a.man = null; a.st = null; a.s = a.total; a.chair = 1; a.dir = 0;
  a.nextStroll = now + strollDelay(a);
  pantryBreakStart(a, now);
  return true;
}

function stageMenuMainToPantry() {
  const a = mainAgent(), g = layout && layout.lounge, now = performance.now();
  if (!a || !g || !layout.byId.get(MAIN_ID)) return showToast(NO_ROUTE_TEXT);
  pantryBreaks++;
  const say = () => {
    emotes.set(MAIN_ID, { icon: '☕', text: '', t0: now, ttl: 1800 });
    logChat(MAIN_ID, MAIN_ID, 'order', '☕ Pantry break');
    announce('AlifGunadi takes a pantry break');
    requestRender();
  };
  if (!a.man && a.slot >= 0) { pantryBreakStart(a, now); say(); return; } // already in the lounge (or on his way) by himself: the break starts there
  const idx = pantrySlotFor(a);
  if (idx < 0) return showToast('The pantry is full');
  const sl = g.slots[idx], path = pathTo(a, g.hub.x, g.hub.y);
  if (!path) return showToast(NO_ROUTE_TEXT);
  for (const q of slotVia(sl).concat([[sl.x, sl.y]])) { // from the hub as the lounge route does: round the furniture, then into the place (a sofa seat is not free floor)
    const l = path.pts[path.pts.length - 1];
    path.total += Math.hypot(q[0] - l[0], q[1] - l[1]);
    path.pts.push(q); path.cum.push(path.total);
  }
  const m = beginManual(a);
  m.path = path; m.d = 0; m.target = { kind: 'pantry', x: sl.x, y: sl.y, slot: idx }; m.mode = 'walking'; m.moving = true; m.last = now;
  say();
  if (reduced) finishWalk(a); // no walking with reduced motion: he is simply there
}

// ---- open / close

function openStageMenu(clientX, clientY, hit, fromKeyboard) {
  if (!stageMenuEl || !layout || !layout.places.length) return false;
  if (typeof closeCharPop === 'function') closeCharPop();
  // the item for what is under the pointer
  let act = null;
  if (hit && hit.kind === 'floor') act = { kind: 'walk', x: hit.x, y: hit.y, label: 'Walk here', icon: '\u{1F463}' };
  else if (hit && (hit.kind === 'desk' || hit.kind === 'agent') && agents.get(hit.id)) act = { kind: 'card', id: hit.id, label: 'Open menu: ' + roleOf(hit.id).label, icon: '\u{1F4AC}' };
  stageMenu.act = act;
  stageMenu.ctxItem.li.hidden = stageMenu.ctxSep.hidden = !act;
  if (act) stageMenuSet(stageMenu.ctxItem, act.label, '', act.icon);
  const cands = stageMenuCands(), hasCeo = stageMenuHasCeo(), main = stageMenuMainState();
  for (const d of STAGE_MENU_ITEMS) stageMenuSet(stageMenu.items.get(d.id), d.label, stageMenuDisabled(d.id, cands, hasCeo, main), d.icon);
  stageMenu.fromKeyboard = !!fromKeyboard;
  stageMenu.opener = fromKeyboard ? document.activeElement : null;
  clearTimeout(stageMenu.closeT); stageMenuEl.classList.remove('is-closing'); // opened again while it was still fading out
  stageMenuEl.hidden = false;
  stageMenu.open = true;
  const w = popWrap.getBoundingClientRect();
  const p = stageMenuPosition({ x: clientX - w.left, y: clientY - w.top, w: stageMenuEl.offsetWidth, h: stageMenuEl.offsetHeight, bw: w.width - POP_SB, bh: w.height - POP_SB, inset: POP_INSET });
  stageMenuEl.style.transform = 'translate3d(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px,0)';
  const first = stageMenuEl.querySelector('li:not([hidden]) button');
  (fromKeyboard && first ? first : stageMenuEl).focus({ preventScroll: true }); // a mouse opens it with focus on the list (arrow keys work), a key on the first item
  return true;
}

// Hide it. With `refocus` the focus that was inside goes back to where it came from (or to the stage); a click elsewhere keeps what it chose.
function closeStageMenu(refocus) {
  if (!stageMenu.open) return;
  const had = stageMenuEl.contains(document.activeElement), back = stageMenu.opener && stageMenu.opener.isConnected ? stageMenu.opener : stage;
  stageMenu.open = false;
  stageMenu.opener = null;
  // a short fade out (the pointer passes through it meanwhile); with reduced motion it goes at once
  if (reduced) stageMenuEl.hidden = true;
  else {
    stageMenuEl.classList.add('is-closing');
    clearTimeout(stageMenu.closeT);
    stageMenu.closeT = setTimeout(() => { stageMenuEl.hidden = true; stageMenuEl.classList.remove('is-closing'); }, 90);
  }
  if (refocus && had) back.focus({ preventScroll: true });
}

function stageMenuRun(act) {
  const ctx = stageMenu.act, kb = stageMenu.fromKeyboard;
  closeStageMenu(true);
  if (act === 'ctx') {
    if (!ctx) return;
    if (ctx.kind === 'walk') { if (!commandMove(ctx.x, ctx.y)) refuse([ctx.x, ctx.y], BLOCKED_TEXT); }
    else if (typeof openAgentCard === 'function') openAgentCard(ctx.id, kb);
  } else if (act === 'main-ceo') stageMenuMainToCeo();
  else if (act === 'main-pantry') stageMenuMainToPantry();
  else {
    const d = STAGE_MENU_ITEMS.find((i) => i.id === act);
    if (d && d.order) stageMenuOrderAll(d.order);
  }
}

if (stageMenuEl) {
  stageMenuEl.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button[data-act]') : null;
    if (!b) return;
    const why = b.getAttribute('aria-disabled') === 'true' ? b.getAttribute('aria-label') : '';
    if (why) { showToast(why); return; } // switched off: the reason is the aria-label ("Label (reason)")
    stageMenuRun(b.dataset.act);
  });
  stageMenuEl.addEventListener('keydown', (e) => {
    const items = [...stageMenuEl.querySelectorAll('li:not([hidden]) button')], i = items.indexOf(document.activeElement);
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); closeStageMenu(true); }
    else if (e.key === 'ArrowDown') { e.preventDefault(); items[(i + 1) % items.length].focus(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); items[(i + items.length - 1) % items.length].focus(); }
    else if (e.key === 'Home') { e.preventDefault(); items[0].focus(); }
    else if (e.key === 'End') { e.preventDefault(); items[items.length - 1].focus(); }
    else if (e.key === 'Tab') closeStageMenu(false);
  });

  // right click: ours on the stage (the floor plan and the green around it); the native menu stays on the cards, the panel and everything else
  stage.addEventListener('contextmenu', (e) => {
    if (!layout || !layout.places.length) return;
    if (e.timeStamp - stageMenu.keyAt < 700) { e.preventDefault(); return; } // the menu key was just handled below
    let hit = null;
    if (e.target === canvas) { const r = canvas.getBoundingClientRect(); hit = hitTest(e.clientX - r.left, e.clientY - r.top); }
    if (openStageMenu(e.clientX, e.clientY, hit, false)) e.preventDefault();
  });
  // keyboard: Shift+F10 or the menu key while the stage itself has focus opens it in the middle of the stage
  stage.addEventListener('keydown', (e) => {
    if (e.target !== stage || !(e.key === 'ContextMenu' || (e.key === 'F10' && e.shiftKey))) return;
    const r = stage.getBoundingClientRect();
    stageMenu.keyAt = e.timeStamp;
    if (openStageMenu(r.left + r.width / 2, r.top + r.height / 2, null, true)) e.preventDefault();
  });

  document.addEventListener('pointerdown', (e) => { if (stageMenu.open && !stageMenuEl.contains(e.target)) closeStageMenu(false); }, true);
  const closeQuiet = () => { if (stageMenu.open) closeStageMenu(false); };
  stage.addEventListener('scroll', closeQuiet, { passive: true });
  stage.addEventListener('wheel', closeQuiet, { passive: true });
  window.addEventListener('resize', closeQuiet);
  window.addEventListener('blur', closeQuiet);
}
