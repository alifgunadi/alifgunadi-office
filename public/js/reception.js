'use strict';

// ---------- the receptionist of the Lobby: a person of the office, not an agent ----------
// She sits at the reception desk (layout.js addLobby) and is drawn like the people at the other desks, but she is not in `agents`: she has no events, no
// status, is not counted anywhere and is not sent around. Click her (or choose her from the list) to open her card and ask something; she answers in a
// bubble and in the card, from what the page already knows about the desks (reception-logic.js). He also gets a greeting when he walks up to her desk.
// Local to the page: nothing is sent to the server. Needs core.js (roleOf), scene.js (drawChar flags), control.js (hitTest), overlays.js, pet-care.js. Her card is a pop-up above her (popover.js) that closes by itself after a question.

const receptionCardEl = document.getElementById('reception-card');
const reception = { id: RECEPTION_ID, seed: 11, x: 0, y: 0, hx: NaN, hy: NaN, fy: 0, hitR: null, say: null, last: 0, count: 0, greetedAt: 0, armed: true, talkUntil: 0 };

// Where she sits (world), from the desk of the layout; null when this layout has no Lobby.
function receptionSpot() {
  const d = layout && layout.lobby && layout.lobby.desk;
  return d ? { x: d.x + CX * d.k, y: d.y + 78 * d.k, k: d.k, desk: d } : null;
}

// The depth-sorted item for render(): the same footprint as a person at a desk, so she sits between her chair back and her desk.
function receptionItem() {
  const s = receptionSpot();
  if (!s) return null;
  reception.x = s.x; reception.y = s.y;
  const f = pjr(s.x, s.y, 0), ck = s.k * P.cs, vc = viewXY(s.x, s.y), vr = viewRect(s.x - 8, s.y - 5, s.x + 8, s.y + 5);
  return { x0: vr[0], x1: vr[2], y0: vr[1], y1: vr[3], k: P.s > 0 ? vc[0] + vc[1] : vc[1], sb: [f[0] - 22 * ck, f[1] - 70 * ck - 12, f[0] + 22 * ck, f[1] + 10], draw: () => drawReceptionist(s) };
}

function drawReceptionist(s) {
  const a = reception, now = performance.now();
  const talking = !!a.say && now < a.say.t0 + a.say.ttl && now < a.talkUntil;
  const main = mainAgent();
  let look = 0;
  if (main && isFinite(main.x) && Math.hypot(main.x - s.x, main.y - s.y) < RECEPTION_GREET_FAR) { // she follows him with her eyes
    const va = viewXY(s.x, s.y), vb = viewXY(main.x, main.y), du = (vb[0] * P.c - vb[1] * P.s) - (va[0] * P.c - va[1] * P.s);
    look = du > 12 ? 1 : du < -12 ? -1 : 0;
  }
  const typing = !talking && !reduced && (animT % 14000) < 6000; // now and then she types
  const v = pj(s.x, s.y, SEAT);
  shading = SMOOTH_SHADING && !CHIBI_LOOK; inking = CHIBI_LOOK; shadeFlip = false;
  try {
    drawChar(RECEPTIONIST, v[0], v[1], {
      pose: 'sit', face: 'front', anim: typing ? 'type' : null, side: false, flip: false, walk4: false, ph: 0, t: animT, seed: a.seed, k: s.k * P.cs,
      status: typing ? 'working' : 'idle', emo: talking ? Emotion.HAPPY : typing ? Emotion.FOCUSED : Emotion.NEUTRAL, speak: talking, look, laugh: false, nod: false,
    }, a);
  } finally { shading = false; inking = false; }
}

function receptionHit(cx, cy) {
  const r = reception.hitR;
  return !!r && !!receptionSpot() && cx >= r.x && cx <= r.x + r.w && cy >= r.y && cy <= r.y + r.h;
}

// Where he stands to talk to her: the visitors' side of her desk.
function receptionFront() {
  const s = receptionSpot();
  return s ? [s.x, s.y + 66 * s.k] : null;
}

function receptionCardOpen() { return !!receptionCardEl && !receptionCardEl.hidden; }

function openReceptionCard(fromKeyboard) {
  if (!receptionCardEl) return;
  if (typeof closeAgentCard === 'function') closeAgentCard();
  if (typeof closePetCard === 'function') closePetCard();
  const wasOpen = receptionCardOpen();
  if (!wasOpen) {
    const says = document.getElementById('reception-card-says');
    if (says && !says.textContent) says.textContent = 'Selamat datang! Silakan tanya apa saja soal kantor.';
    if (typeof announce === 'function') announce('Resepsionis dibuka');
  }
  openCharPop(receptionCardEl, () => reception.hitR, !!fromKeyboard);
}

function closeReceptionCard() {
  if (!receptionCardEl) return;
  closeCharPop(receptionCardEl);
}

function receptionInfo() {
  return { now: new Date(), desks: desks.map((d) => ({ id: d.id, label: roleOf(d.id).label, status: d.status, guest: !!d.guest, placeholder: !!d.placeholder })) };
}

// She says something (bubble above her, and the line in the card).
function receptionSay(ans, now) {
  reception.say = { icon: ans.icon, text: ans.say, t0: now, ttl: RECEPTION_SAY_MS };
  reception.talkUntil = now + RECEPTION_SAY_MS * 0.6;
  const says = document.getElementById('reception-card-says');
  if (says) says.textContent = ans.text;
  logChat(RECEPTION_ID, MAIN_ID, 'reply', ans.text); // Obrolan tab (chatlog.js)
  if (typeof announce === 'function') announce('Resepsionis: ' + ans.text);
  requestRender();
  setTimeout(requestRender, RECEPTION_SAY_MS + 80); // clears it when nothing else is redrawing (reduced motion)
}

// A question from the card. Returns false when it was refused.
function askReception(actionId) {
  if (!receptionActionById(actionId) || !receptionSpot()) return false;
  const now = performance.now();
  if (!receptionReady(reception.last, now)) return false;
  reception.last = now;
  logChat(MAIN_ID, RECEPTION_ID, 'question', receptionActionById(actionId).label); // Obrolan tab (chatlog.js)
  receptionSay(receptionAnswer(actionId, receptionInfo(), ++reception.count), now);
  return true;
}

// Called every frame: he comes up to her desk and she greets him.
function updateReception(now) {
  const s = receptionSpot(), a = mainAgent();
  if (!s || !a || !isFinite(a.x) || reduced) return;
  const near = Math.hypot(a.x - s.x, a.y - s.y);
  if (near > RECEPTION_GREET_FAR) reception.armed = true;
  if (receptionShouldGreet(near, reception.armed, reception.greetedAt, now)) {
    reception.armed = false; reception.greetedAt = now;
    receptionSay(receptionAnswer('greet', receptionInfo(), ++reception.count), now);
  }
}

// Screen space (css px), called from drawOverlays: her answer above her head.
function drawReceptionCare(cssW) {
  const r = reception.say;
  if (!r || !receptionSpot()) return;
  const now = performance.now();
  if (now >= r.t0 + r.ttl) { reception.say = null; return; }
  if (!isFinite(reception.hx)) return;
  const left = r.t0 + r.ttl - now, bx = Math.max(BUBBLE_MAX / 2 + 6, Math.min(reception.hx * sc, cssW - BUBBLE_MAX / 2 - 6));
  ctx.globalAlpha = left < 400 ? Math.max(0, left / 400) : 1;
  bubble(r.text, bx, Math.max(2, reception.hy * sc - 6 - 35), '#9f1239', r.icon, 1, '#9f1239');
  ctx.globalAlpha = 1;
}

if (receptionCardEl) {
  document.getElementById('reception-card-close').addEventListener('click', closeReceptionCard);
  receptionCardEl.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button[data-ask]') : null;
    if (b && !b.disabled && askReception(b.dataset.ask)) closeReceptionCard(); // her bubble stays uncovered; the whole answer is in the Obrolan tab
  });
  const chips = document.getElementById('reception-card-chips');
  for (const x of RECEPTION_ACTIONS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.ask = x.id;
    b.textContent = x.icon + ' ' + x.label;
    b.setAttribute('aria-label', x.label);
    chips.append(b);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && receptionCardOpen() && !isTypingTarget(document.activeElement)) closeReceptionCard(); });
  // a keyboard way in: she is the last item of the list for screen readers
  const li = document.createElement('li');
  li.tabIndex = 0; li.textContent = 'Resepsionis: Lobby';
  li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openReceptionCard(true); } });
  const list = document.getElementById('agent-list');
  if (list) list.append(li);
}
