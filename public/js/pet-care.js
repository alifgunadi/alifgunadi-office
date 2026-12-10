'use strict';

// ---------- the dragon as a target: click it (or choose it from the list) to open its card, then pet it or feed it ----------
// It is beside him all the time, so nothing needs to walk: the dragon answers in a bubble, hops and wags its tail for a moment. Not while
// he rides it. Rules and texts: pet-care-logic.js. Nothing changes a desk or a status and nothing is sent to the server.
// Needs pet.js, control.js (hitTest), overlays.js, agent-card.js.

const petCardEl = document.getElementById('pet-card');
let petCare = null;          // { icon, text, t0, ttl } above the dragon
let petCareLast = 0;         // when the last action was
let petFed = [];             // the times it was fed
let petCareCount = 0;        // makes the answers rotate

// The dragon on the screen (css px) for clicks: a box around the body, nose to tail, a bit above the floor for the wings.
function petHitBox() {
  if (!pet.ready || pet.ride) return null;
  const p = pj(pet.x, pet.y, 22 * PET_SCALE), w = 46 * PET_SCALE * P.K;
  return { x: p[0] * sc - w, y: p[1] * sc - w * 0.95, w: w * 2, h: w * 1.5 };
}

function petCardOpen() { return !!petCardEl && !petCardEl.hidden; }

function openPetCard() {
  if (!petCardEl) return;
  if (typeof closeAgentCard === 'function') closeAgentCard();
  const wasOpen = petCardOpen();
  petCardEl.hidden = false;
  updatePetCard();
  if (!wasOpen && typeof announce === 'function') announce('Detail dragon dibuka');
}

function closePetCard() {
  if (!petCardEl) return;
  const hadFocus = petCardEl.contains(document.activeElement);
  petCardEl.hidden = true;
  if (hadFocus) { const stage = document.querySelector('.stage'); if (stage) stage.focus(); }
}

// Chips are off while he rides it (the dragon is in the air) and for a moment after each action.
function updatePetCard() {
  if (!petCardEl || petCardEl.hidden) return;
  const off = !pet.ready || !!pet.ride;
  for (const b of petCardEl.querySelectorAll('button[data-care]')) b.disabled = off;
  const meta = document.getElementById('pet-card-meta');
  if (meta) meta.textContent = off ? 'Lagi terbang bareng AlifGunadi' : petCareFull(petFed, Date.now()) ? 'Kenyang' : 'Santai di dekat AlifGunadi';
}

// An action from the card. Returns false when it was refused.
function careForPet(actionId) {
  if (!petCareActionById(actionId) || !pet.ready || pet.ride) return false;
  const now = performance.now();
  if (!petCareReady(petCareLast, now)) return false;
  petFed = petCarePrune(petFed, now);
  const full = actionId === 'feed' && petCareFull(petFed, now);
  if (actionId === 'feed' && !full) petFed.push(now);
  const text = petCareReply(actionId, full, ++petCareCount), icon = petCareIcon(actionId, full);
  petCare = { icon, text, t0: now, ttl: PET_CARE_MS };
  petCareLast = now;
  if (!full) pet.joy = now + (reduced ? 0 : PET_JOY_MS);
  announce('Dragon: ' + text);
  updatePetCard();
  requestRender();
  setTimeout(() => { requestRender(); updatePetCard(); }, PET_CARE_MS + 80); // clears it when nothing else is redrawing (reduced motion)
  return true;
}

function petCareActive(now) {
  return !!petCare && now < petCare.t0 + petCare.ttl;
}

// Screen space (css px), called from drawOverlays: the answer above the dragon's head.
function drawPetCare(cssW) {
  if (!petCare) return;
  const now = performance.now();
  if (now >= petCare.t0 + petCare.ttl) { petCare = null; return; }
  if (!pet.ready) return;
  const p = pj(pet.x, pet.y, 66 * PET_SCALE), left = petCare.t0 + petCare.ttl - now;
  ctx.globalAlpha = left < 400 ? Math.max(0, left / 400) : 1;
  const bx = Math.max(BUBBLE_MAX / 2 + 6, Math.min(p[0] * sc, cssW - BUBBLE_MAX / 2 - 6));
  bubble(petCare.text, bx, Math.max(2, p[1] * sc - 40), '#db2777', petCare.icon, 1, '#db2777');
  ctx.globalAlpha = 1;
}

if (petCardEl) {
  document.getElementById('pet-card-close').addEventListener('click', closePetCard);
  petCardEl.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button[data-care]') : null;
    if (b && !b.disabled) careForPet(b.dataset.care);
  });
  const chips = document.getElementById('pet-card-chips');
  for (const x of PET_CARE_ACTIONS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.care = x.id;
    b.textContent = x.icon + ' ' + x.label;
    b.setAttribute('aria-label', x.label);
    chips.append(b);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && petCardOpen() && !isTypingTarget(document.activeElement)) closePetCard(); });
  setInterval(() => { if (petCardOpen() && !document.hidden) updatePetCard(); }, 2000); // follows the ride on and off
  // a keyboard way in: the dragon is the last item of the list for screen readers
  const li = document.createElement('li');
  li.tabIndex = 0; li.textContent = 'Dragon: peliharaan AlifGunadi';
  li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPetCard(); } });
  const list = document.getElementById('agent-list');
  if (list) list.append(li);
}
