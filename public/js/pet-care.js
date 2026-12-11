'use strict';

// ---------- the dragon as a target: click it (or choose it from the list) to open its card, then pet it or feed it ----------
// It is beside him all the time, so nothing needs to walk: the dragon answers in a bubble, hops and wags its tail for a moment. Not while
// he rides it. Rules and texts: pet-care-logic.js. Nothing changes a desk or a status and nothing is sent to the server.
// Its card is a pop-up above the dragon (popover.js) and closes by itself after an action. Needs pet.js, control.js (hitTest), overlays.js, agent-card.js.

const petCardEl = document.getElementById('pet-card');
let petCare = null;          // { icon, text, t0, ttl } above the dragon
let petCareLast = 0;         // when the last action was
let petFed = [];             // the times it was fed
let petCareCount = 0;        // makes the answers rotate

// The dragon on the screen (css px) for clicks: a box around the body, nose to tail, a bit above the floor for the wings.
function petBox() {
  if (!pet.ready) return null;
  const p = pj(pet.x, pet.y, 22 * PET_SCALE), w = 46 * PET_SCALE * P.K;
  return { x: p[0] * sc - w, y: p[1] * sc - w * 0.95, w: w * 2, h: w * 1.5 };
}
function petHitBox() { return pet.ride ? null : petBox(); } // no clicks while he rides it; its card still follows it (petBox)

function petCardOpen() { return !!petCardEl && !petCardEl.hidden; }

function openPetCard(fromKeyboard) {
  if (!petCardEl) return;
  if (typeof closeAgentCard === 'function') closeAgentCard();
  if (typeof closeReceptionCard === 'function') closeReceptionCard();
  const wasOpen = petCardOpen();
  petCardEl.hidden = false; // updatePetCard needs it shown; openCharPop measures and places it
  updatePetCard();
  openCharPop(petCardEl, petBox, !!fromKeyboard);
  if (!wasOpen && typeof announce === 'function') announce('Detail dragon dibuka');
}

function closePetCard() {
  if (!petCardEl) return;
  closeCharPop(petCardEl);
}

// The rest chip: "Istirahat" while it follows him, "Ikut Alif" while it lies down (words only, as the chips of the design).
function petRestChipText() { return pet.rest ? PET_WAKE_LABEL : 'Istirahat'; }
let petLastReply = ''; // its last answer, shown in the card (the design)

// Chips are off while he rides it (the dragon is in the air) and for a moment after each action.
function updatePetCard() {
  if (!petCardEl || petCardEl.hidden) return;
  const off = !pet.ready || !!pet.ride;
  for (const b of petCardEl.querySelectorAll('button[data-care]')) b.disabled = off;
  const rest = petCardEl.querySelector('button[data-care="rest"]');
  if (rest) { rest.textContent = petRestChipText(); rest.setAttribute('aria-label', pet.rest ? PET_WAKE_LABEL : 'Istirahat'); rest.setAttribute('aria-pressed', String(!!pet.rest)); }
  const meta = document.getElementById('pet-card-meta');
  if (meta) meta.textContent = off ? 'Terbang bareng Alif' : pet.rest ? 'Istirahat · tidak ikut Alif' : petCareFull(petFed, Date.now()) ? 'Kenyang · selalu di samping Alif' : 'Ikut Alif · selalu di samping Alif';
  const says = document.getElementById('pet-card-says');
  if (says && says.textContent !== petLastReply) says.textContent = petLastReply;
}

// An action from the card. Returns false when it was refused.
function careForPet(actionId) {
  if (!petCareActionById(actionId) || !pet.ready || pet.ride) return false;
  const now = performance.now();
  if (!petCareReady(petCareLast, now)) return false;
  if (actionId === 'rest') return toggleRest(now);
  petFed = petCarePrune(petFed, now);
  const full = actionId === 'feed' && petCareFull(petFed, now);
  if (actionId === 'feed' && !full) petFed.push(now);
  const text = petCareReply(actionId, full, ++petCareCount), icon = petCareIcon(actionId, full);
  petCare = { icon, text, t0: now, ttl: PET_CARE_MS };
  petCareLast = now;
  if (!full) noteRelation('pet', 'pet', actionId); // relationship points under the key 'pet' (relation.js; no UI for it yet)
  const act = petCareActionById(actionId);
  logChat(MAIN_ID, CHATLOG_PET, 'action', act.icon + ' ' + act.label); // Obrolan tab (chatlog.js)
  logChat(CHATLOG_PET, MAIN_ID, 'reply', text);
  petLastReply = text;
  if (!full && !pet.rest) pet.joy = now + (reduced ? 0 : PET_JOY_MS); // a sleeping dragon does not hop
  announce('Naga: ' + text);
  updatePetCard();
  requestRender();
  setTimeout(() => { requestRender(); updatePetCard(); }, PET_CARE_MS + 80); // clears it when nothing else is redrawing (reduced motion)
  return true;
}

// The rest chip: lie down where it stands and stop following him (and stop flying with him), or get up and follow him again.
function toggleRest(now) {
  const waking = !!pet.rest, id = waking ? 'wake' : 'rest';
  if (waking) pet.rest = null;
  else { pet.rest = { x: pet.x, y: pet.y }; pet.path = null; pet.moving = false; pet.away = false; pet.joy = 0; }
  const text = petCareReply(id, false, ++petCareCount);
  petCare = { icon: petCareIcon(id, false), text, t0: now, ttl: PET_CARE_MS };
  petCareLast = now;
  const rest = petCareActionById('rest');
  logChat(MAIN_ID, CHATLOG_PET, 'action', waking ? PET_WAKE_ICON + ' ' + PET_WAKE_LABEL : rest.icon + ' ' + rest.label); // Obrolan tab (chatlog.js)
  logChat(CHATLOG_PET, MAIN_ID, 'reply', text);
  petLastReply = text;
  announce('Naga: ' + text);
  updatePetCard();
  requestRender();
  setTimeout(() => { requestRender(); updatePetCard(); }, PET_CARE_MS + 80);
  return true;
}

function petCareActive(now) {
  return !!petCare && now < petCare.t0 + petCare.ttl;
}

// Screen space (css px), called from drawOverlays: the answer above the dragon's head, and the little z's of a dragon that sleeps.
function drawPetCare(cssW) {
  if (pet.rest && pet.ready && !pet.ride && !reduced) {
    const p = pj(pet.x, pet.y, 40 * PET_SCALE), ph = (performance.now() / 1800) % 1;
    ctx.fillStyle = '#5b6475'; ctx.font = '800 ' + Math.round(11 + 5 * ph) + 'px ' + FONT; ctx.textAlign = 'center'; ctx.globalAlpha = 1 - ph * 0.8;
    ctx.fillText('z', p[0] * sc + 10 + ph * 8, p[1] * sc - ph * 22);
    ctx.globalAlpha = 1;
  }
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
    if (b && !b.disabled && careForPet(b.dataset.care)) closePetCard(); // like the Sims menu: the answer bubble above the dragon stays uncovered
  });
  const note = document.getElementById('pet-card-note');
  if (note) note.textContent = 'Kenyang setelah ' + PET_FULL_COUNT + ' kali makan dalam ' + Math.round(PET_FULL_MS / 60000) + ' menit';
  const chips = document.getElementById('pet-card-chips');
  for (const x of PET_CARE_ACTIONS) {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'chip'; b.dataset.care = x.id;
    b.textContent = x.label;
    b.setAttribute('aria-label', x.label);
    if (x.id === 'rest') b.setAttribute('aria-pressed', 'false');
    chips.append(b);
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && petCardOpen() && !isTypingTarget(document.activeElement)) closePetCard(); });
  setInterval(() => { if (petCardOpen() && !document.hidden) updatePetCard(); }, 2000); // follows the ride on and off
  // a keyboard way in: the dragon is the last item of the list for screen readers
  const li = document.createElement('li');
  li.tabIndex = 0; li.textContent = 'Naga: peliharaan AlifGunadi';
  li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openPetCard(true); } });
  const list = document.getElementById('agent-list');
  if (list) list.append(li);
}
