'use strict';

// ---------- orders: send a character to the lounge or the CEO room, ask it to follow, send it back ----------
// The buttons are in the agent card ("Order"). Rules and texts: orders-logic.js. A character under an order is moved by updateOrdered (called
// from updateAgents) and uses the same record as AlifGunadi under manual control, a.man: { mode: 'walking' | 'standing' | 'following' | 'returning',
// path, d, dist, moving, target: { kind, x, y }, facing, until, ... }. Sent to the lounge from its desk it uses the ordinary lounge route
// instead (a.order, see updateAgents): it sits on the sofa like the others. Everything is local to the page. Needs control.js, interact.js, agents.js.

const FOLLOW_REPLAN_MS = 400;
let orderCount = 0;

const agentOrdered = (a) => !!a && a.id !== MAIN_ID && !!(a.order || a.man);
const statusOf = (a) => (deskMap.get(a.id) || {}).status || a.status;

function orderZone(key) {
  return layout && layout.zones.find((z) => z.key === key) || null;
}

function takenSpots(except) {
  const out = [];
  for (const o of agents.values()) {
    if (o === except || !o.man || !o.man.target || o.id === MAIN_ID) continue;
    const t = o.man.target;
    if (t.kind === 'ceo' || t.kind === 'lounge') out.push([t.x, t.y]);
    if (o.man.mode === 'following' && o.man.goal) out.push(o.man.goal);
  }
  return out;
}

// He gives an order. Returns false when it was refused (the reason is shown).
function orderTo(id, orderId) {
  if (typeof duelOnOrder === 'function') duelOnOrder(id); // an order to the agent he is dueling ends the duel (battle-duel.js)
  const a = agents.get(id), ord = orderById(orderId);
  if (!a || !ord || id === MAIN_ID || !layout || !layout.byId.get(id)) return false;
  const why = orderBlocked(orderId, statusOf(a), agentOrdered(a));
  if (why) { showToast(why); return false; }
  const now = performance.now();
  let ok = true;
  if (orderId === 'back') orderGoBack(a, now);
  else if (orderId === 'lounge') ok = orderLounge(a, now);
  else if (orderId === 'ceo') ok = orderCeo(a, now);
  else if (orderId === 'follow') ok = orderFollow(a, now);
  if (ok === 'refused') return false; // it showed its own reason
  if (!ok) { showToast(NO_ROUTE_TEXT); return false; }
  const text = orderReply(orderId, ++orderCount);
  logChat(MAIN_ID, id, 'order', ord.icon + ' ' + ord.label); // Chat tab (chatlog.js)
  logChat(id, MAIN_ID, 'reply', text);
  noteRelation(id, 'order', orderId); // the order was accepted: relationship points (relation.js)
  emotes.set(MAIN_ID, { icon: ord.icon, text: '', t0: now, ttl: 1800 });
  emotes.set(id, { icon: ord.icon, text, t0: now + (reduced ? 0 : 400), ttl: EMOTE_MS });
  announce('AlifGunadi tells ' + roleOf(id).label + ': ' + ord.label);
  requestRender();
  setTimeout(requestRender, EMOTE_MS + 500);
  return true;
}

// Takes the character off its desk's schedule and puts it under his orders (a.man), where it stands now.
function beginOrdered(a, now) {
  if (a.man) return a.man;
  cancelStroll(a);
  releaseSlot(a);
  a.order = null;
  a.route = null; a.total = 0; a.prefix = 0;
  a.s = 1; // anything above 0.5 means "away from the desk": the chair slides out, the bubble gives way to a dot
  a.man = { mode: 'standing', path: null, d: 0, dist: 0, moving: false, target: null, facing: [0, 1], until: 0, goal: null, nextPlan: 0, key: layoutKey(layout) };
  return a.man;
}

function startWalk(a, kind, spot, now) {
  const path = pathTo(a, spot[0], spot[1]);
  if (!path) return false;
  const m = beginOrdered(a, now);
  m.path = path; m.d = 0; m.mode = 'walking'; m.moving = true; m.target = { kind, x: spot[0], y: spot[1] }; m.goal = null; m.until = 0;
  if (reduced) orderArrived(a, now); // no walking with reduced motion: it is simply there
  return true;
}

function orderLounge(a, now) {
  // not under another order (at its desk, on its way, or already in the lounge): the ordinary lounge route, which sits it on the sofa
  if (!a.man) { a.hold = 0; a.order = { kind: 'lounge', until: now + ORDER_LOUNGE_MS }; return true; }
  // it stands somewhere else on an order (the CEO room, following him): it walks to the lounge itself
  const z = layout.lounge && layout.lounge.z, hub = layout.lounge && layout.lounge.hub;
  if (!z || !hub) return false;
  const spots = orderSpots(layoutNav(layout), [hub.x, hub.y], [z.x, z.y, z.x + z.w, z.y + z.h - 40], takenSpots(a), a);
  for (let i = 0; i < Math.min(spots.length, 4); i++) if (startWalk(a, 'lounge', spots[i], now)) return true;
  return false;
}

function orderCeo(a, now) {
  const z = orderZone('trainer'), p = layout.byId.get(MAIN_ID);
  if (!z || !p) return false;
  const spots = orderSpots(layoutNav(layout), deskFront(p), [z.x, z.y, z.x + z.w, z.y + z.h], takenSpots(a), a);
  for (let i = 0; i < Math.min(spots.length, 4); i++) if (startWalk(a, 'ceo', spots[i], now)) return true;
  return false;
}

function orderFollow(a, now) {
  let n = 0;
  for (const o of agents.values()) if (o !== a && o.man && o.man.mode === 'following') n++;
  if (n >= MAX_FOLLOWERS) { showToast('At most ' + MAX_FOLLOWERS + ' can follow'); return 'refused'; }
  a.order = null;
  const m = beginOrdered(a, now);
  m.mode = 'following'; m.path = null; m.moving = false; m.target = { kind: 'follow', x: a.x, y: a.y }; m.until = now + ORDER_FOLLOW_MS; m.goal = null; m.nextPlan = 0;
  return true;
}

// A walk to the chair of its own desk. The chair is an obstacle on the grid (it is only free for him), so the path goes to the walkway beside the desk
// (where the ordinary desk route starts) and slides into the seat from there.
function pathToSeat(a, p, seat) {
  for (const w of [[p.x + (CX + 86) * p.k, p.y + 84 * p.k], deskFront(p)]) {
    const path = pathTo(a, w[0], w[1]);
    if (!path) continue;
    path.pts.push(seat);
    path.cum.push(path.total + Math.hypot(seat[0] - w[0], seat[1] - w[1]));
    path.total = path.cum[path.cum.length - 1];
    return path;
  }
  return null;
}

// Back to its desk: by the lounge route when it was sent there from its desk, by its own path otherwise.
function orderGoBack(a, now) {
  a.hold = now + LEAVE_GRACE_MS; // see updateAgents: otherwise an idle character walks straight back to the lounge from its desk
  if (a.order) { a.order = null; return; }
  if (!a.man) return;
  const p = layout.byId.get(a.id);
  const s = p ? deskSeat(p) : null;
  const path = s ? pathToSeat(a, p, s) : null;
  if (!path) { a.man = null; a.s = 0; return; } // no way: it is simply at its desk
  const m = a.man;
  m.path = path; m.d = 0; m.mode = 'returning'; m.moving = true; m.target = { kind: 'seat', x: s[0], y: s[1] }; m.goal = null; m.until = 0;
  if (reduced) orderArrived(a, now);
}

function orderArrived(a, now) {
  const m = a.man, last = m.path.pts[m.path.pts.length - 1];
  a.x = last[0]; a.y = last[1];
  m.d = m.path.total; m.moving = false; m.path = null;
  if (m.mode === 'returning') {
    a.man = null; a.s = 0; // seated: the normal behaviour takes over again
    announce(roleOf(a.id).label + ' goes back to their desk');
    return;
  }
  m.mode = 'standing';
  m.until = now + ORDER_STAY_MS;
  const p = layout.byId.get(MAIN_ID), s = p ? deskSeat(p) : [a.x, a.y + 1], dx = s[0] - a.x, dy = s[1] - a.y;
  m.facing = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy) || 1]; // looks at the desk of the CEO
}

function walkOrderPath(a, m, speed, dt) {
  m.d = Math.min(m.path.total, m.d + speed * dt);
  const q = samplePath(m.path.pts, m.path.cum, m.d);
  a.x = q.x; a.y = q.y;
  const du = screenDu(q.dx, q.dy);
  a.hdx = q.dx; a.hdy = q.dy;
  if (Math.abs(du) > 0.01) a.flip = du < 0;
  m.dist += speed * dt;
  return m.d >= m.path.total;
}

function followStep(a, dt, now) {
  const m = a.man, owner = mainAgent();
  if (!owner || now >= m.until) { orderGoBack(a, now); return; }
  const g = layoutNav(layout);
  if (m.path && m.goalFor && Math.hypot(owner.x - m.goalFor[0], owner.y - m.goalFor[1]) > 48) m.path = null; // he moved on: choose again
  if (!m.path && followNeedsWalk(a, owner) && now >= m.nextPlan) {
    const spots = followSpots(g, owner, a, takenSpots(a));
    m.nextPlan = now + FOLLOW_REPLAN_MS;
    for (let i = 0; i < Math.min(spots.length, 4); i++) {
      const path = pathTo(a, spots[i][0], spots[i][1]);
      if (path) { m.path = path; m.d = 0; m.goal = spots[i]; m.goalFor = [owner.x, owner.y]; break; }
    }
  }
  if (m.path && !reduced && walkOrderPath(a, m, WALK_SPEED * FOLLOW_SPEED_MUL, dt)) m.path = null;
  if (m.path && reduced) { const last = m.path.pts[m.path.pts.length - 1]; a.x = last[0]; a.y = last[1]; m.path = null; }
  m.moving = !!m.path;
  if (!m.moving) {
    const dx = owner.x - a.x, dy = owner.y - a.y;
    m.facing = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy) || 1];
  }
}

// Called from updateAgents (agents.js) for every character but AlifGunadi that has a.man. Returns true when it handled the character this frame.
function updateOrdered(a, dt, now) {
  const m = a.man, L = layout;
  if (!L.byId.get(a.id) || m.key !== layoutKey(L)) { a.man = null; a.s = 0; return false; } // the floor was rebuilt: back at its desk
  if (m.mode !== 'returning' && (a.status === 'working' || a.status === 'waiting')) orderGoBack(a, now); // real work always wins
  if (!a.man) return false;
  const mm = a.man;
  if (mm.mode === 'walking' || mm.mode === 'returning') {
    if (mm.path && walkOrderPath(a, mm, WALK_SPEED, dt)) orderArrived(a, now);
  } else if (mm.mode === 'following') {
    followStep(a, dt, now);
  } else if (mm.mode === 'standing' && mm.until && now >= mm.until) {
    orderGoBack(a, now);
  }
  const cur = a.man;
  if (!cur) return false;
  a.dir = cur.moving ? 1 : 0;
  a.chair = reduced ? 1 : Math.max(0, Math.min(1, a.chair + (1 - a.chair) * Math.min(1, dt * 8)));
  a.loc = cur.mode === 'following' ? 'following AlifGunadi' : cur.mode === 'returning' ? 'walking' : cur.mode === 'walking' ? 'walking' : 'on the floor';
  return true;
}

// The buttons in the agent card: built once, switched on and off with the state of the character the card shows (agent-card.js calls updateOrderChips).
function updateOrderChips(id) {
  const root = document.getElementById('agent-card-orders');
  if (!root) return;
  const a = agents.get(id);
  for (const b of root.querySelectorAll('button[data-order]')) {
    const ord = orderById(b.dataset.order);
    const why = a && ord ? orderBlocked(ord.id, statusOf(a), agentOrdered(a)) : '';
    b.disabled = !a || !!why;
    b.title = why;
    b.setAttribute('aria-label', ord ? ord.label + (why ? ' (' + why + ')' : '') : '');
  }
}

(function buildOrderChips() {
  const root = document.getElementById('agent-card-orders');
  if (!root) return;
  for (const o of ORDERS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.order = o.id;
    b.textContent = o.label;
    b.setAttribute('aria-label', o.label);
    root.append(b);
  }
  root.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button[data-order]') : null;
    if (!b || b.disabled || !cardId) return;
    if (orderTo(cardId, b.dataset.order)) closeAgentCard(); // the pop-up closes once the order is given
    else updateOrderChips(cardId);
  });
})();
