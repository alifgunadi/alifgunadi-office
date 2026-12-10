'use strict';

// ---------- AlifGunadi and the other characters: social actions ----------
// The buttons live in the pop-up above the character (agent-card.js, popover.js, index.html): a wave, a high-five, coffee, a cheer, a hug, holding hands, coffee together, a flower and three questions. If he is not next to
// the character yet he walks up to it first (control.js) and the action plays when he arrives. The character answers in a bubble above its
// head, AlifGunadi shows the icon above his own. Passive: somebody who has him close glances up and waves now and then. What is said and
// when: interact-logic.js. Every accepted action gives relationship points (relation.js: Asing/Kenal/Akrab/Sahabat); somebody closer answers warmer and glances
// up from further away and more often. Nothing changes a desk or a status and nothing is sent to the server. Needs control.js, scene.js, agent-card.js, relation.js.

const emotes = new Map();    // who shows it (a desk id, MAIN_ID for AlifGunadi) -> { icon, text, t0, ttl } (t0 may be in the future: the answer comes a moment later)
const lastAct = new Map();   // desk id -> when the last action on it was
let pendingAct = null;       // an action waiting for him to arrive: { id, actionId, at }
let actCount = 0;            // makes the answers rotate

const PENDING_MS = 30000;    // he must arrive within this time for the action to play
const ANSWER_DELAY_MS = 400; // the answer follows his action by this much (not with reduced motion)
const MAX_GLANCES = 2;       // how many characters glance up in one frame at most

function nearAgent(id) {
  const m = mainAgent(), a = agents.get(id);
  return !!m && !!a && isFinite(m.x) && isFinite(a.x) && Math.hypot(m.x - a.x, m.y - a.y) <= INTERACT_NEAR;
}

// An action from the agent card. Returns false when it was refused (a bad id, too soon, no way there).
function interactWith(id, actionId) {
  if (!id || id === MAIN_ID || !interactActionById(actionId) || !agents.get(id)) return false;
  const now = performance.now();
  if (!interactReady(lastAct.get(id), now)) return false;
  const m = mainAgent();
  if (nearAgent(id) && !(m.man && m.man.mode === 'walking')) { playAction(id, actionId); return true; }
  pendingAct = { id, actionId, at: now }; // set first: with reduced motion the walk ends inside commandApproach
  if (!commandApproach(id)) { pendingAct = null; showToast(NO_ROUTE_TEXT); return false; }
  return true;
}

// Called by control.js when he has walked up to a desk or a character.
function onMainArrived(id) {
  const p = pendingAct;
  pendingAct = null;
  if (p && p.id === id && performance.now() - p.at < PENDING_MS) playAction(id, p.actionId);
}

function playAction(id, actionId) {
  const act = interactActionById(actionId), a = agents.get(id);
  if (!act || !a) return;
  const now = performance.now(), d = deskMap.get(id) || {}, delay = reduced ? 0 : ANSWER_DELAY_MS;
  const text = interactReply(actionId, id, d.status || a.status, ++actCount, relationTierOf(id)); // closer characters answer warmer (relation.js)
  emotes.set(MAIN_ID, { icon: act.icon, text: '', t0: now, ttl: delay + EMOTE_MS / 2 });
  emotes.set(id, { icon: act.icon, text, t0: now + delay, ttl: EMOTE_MS });
  lastAct.set(id, now);
  const topic = INTERACT_TOPICS.some((t) => t.id === actionId);
  noteRelation(id, topic ? 'topic' : 'emote', actionId); // the action was accepted (interactReady in interactWith): relationship points
  logChat(MAIN_ID, id, topic ? 'question' : 'action', topic ? act.label : act.icon + ' ' + act.label); // Obrolan tab (chatlog.js)
  logChat(id, MAIN_ID, 'reply', text);
  announce('AlifGunadi: ' + act.label + '. ' + roleOf(id).label + ': ' + text);
  requestRender();
  setTimeout(requestRender, delay + EMOTE_MS + 80); // clears it when nothing else is redrawing (reduced motion)
}

// Every frame (scene.js): somebody who has him close glances up, waves, and turns the eyes to him; each one only now and then.
function updateReactions(now) {
  const m = mainAgent();
  if (!m || !isFinite(m.x) || !isFinite(m.y) || (typeof replayActive !== 'undefined' && replayActive)) return;
  updateWake(m, now);
  if (!reduced) updateBows(m, now);
  let n = 0;
  for (const a of agents.values()) {
    if (n >= MAX_GLANCES) break;
    if (a.id === MAIN_ID || !isFinite(a.x) || !isFinite(a.y) || emotes.has(a.id) || bowActive(a.bowAt, now)) continue;
    const k = relationGreet(a.id); // somebody close to him glances up from further away and more often
    if (!reactionDue(Math.hypot(a.x - m.x, a.y - m.y), a.reactAt, now, k.radius, k.cooldown)) continue;
    a.reactAt = now;
    a.react = { look: reactionLook(screenDu(m.x - a.x, m.y - a.y)), until: now + GLANCE_MS };
    emotes.set(a.id, { icon: '\u{1F44B}', text: '', t0: now, ttl: GLANCE_MS });
    setTimeout(requestRender, GLANCE_MS + 80);
    n++;
  }
}

// Somebody asleep at the desk wakes up when he passes close and stays awake for WAKE_MS after the last time he was close (scene.js: no sleepy face, no z). It only
// changes how they are drawn, never a desk status. The redraws are for reduced motion, where nothing else redraws.
function updateWake(m, now) {
  for (const a of agents.values()) {
    if (a.id === MAIN_ID || !isFinite(a.x) || !isFinite(a.y) || !wakeDue(Math.hypot(a.x - m.x, a.y - m.y))) continue;
    const was = awakeActive(a.wakeUntil, now);
    a.wakeUntil = now + WAKE_MS;
    if (!was) { requestRender(); setTimeout(requestRender, WAKE_MS + 80); }
  }
}

// Somebody who comes within BOW_RADIUS of him bows to him, once per approach (it must have been BOW_REARM away to bow again). Only somebody who stands or sits
// (not while walking), and not with reduced motion. The bow itself is drawn by drawChar (o.bow, 0..2, characters.js) from `bowLevel` (interact-logic.js).
function updateBows(m, now) {
  for (const a of agents.values()) {
    if (a.id === MAIN_ID || !isFinite(a.x) || !isFinite(a.y)) continue;
    const dist = Math.hypot(a.x - m.x, a.y - m.y);
    if (bowRearm(dist)) a.bowArmed = true;
    else if (bowDue(dist, a.bowArmed) && a.dir === 0 && !a.st && !(a.man && a.man.moving) && !bowActive(a.bowAt, now)) {
      a.bowArmed = false;
      a.bowAt = now;
      setTimeout(requestRender, BOW_MS + 80); // clears the pose when nothing else is redrawing
    }
  }
}

// Screen space (css px), called from drawOverlays after the other bubbles: the answer above the status bubble of a desk, or above the colour dot of a character away from it.
function drawEmotes(cssW) {
  if (!emotes.size) return;
  const now = performance.now();
  for (const [id, e] of emotes) {
    if (now >= e.t0 + e.ttl) { emotes.delete(id); continue; }
    if (now < e.t0) continue;
    const a = agents.get(id);
    if (!a || !isFinite(a.hx) || !isFinite(a.hy)) { emotes.delete(id); continue; }
    const left = e.t0 + e.ttl - now, away = a.s > 0.5;
    ctx.globalAlpha = left < 400 ? Math.max(0, left / 400) : 1;
    if (e.text) {
      const bx = Math.max(BUBBLE_MAX / 2 + 6, Math.min(a.hx * sc, cssW - BUBBLE_MAX / 2 - 6));
      bubble(e.text, bx, Math.max(2, a.hy * sc - (away ? 55 : 77)), '#db2777', e.icon, 1, '#db2777');
    } else {
      speechIcon(Math.max(40, Math.min(a.hx * sc, cssW - 40)), Math.max(2, a.hy * sc - (away ? 62 : 70)), e.icon);
    }
    ctx.globalAlpha = 1;
  }
}

// The buttons in the agent card.
(function buildActionChips() {
  const root = document.getElementById('agent-card-actions');
  if (!root) return;
  const fill = (el, list) => {
    if (!el) return;
    for (const x of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip'; b.dataset.action = x.id;
      b.textContent = x.icon + ' ' + x.label;
      b.setAttribute('aria-label', x.label);
      el.append(b);
    }
  };
  fill(document.getElementById('agent-card-emotes'), INTERACT_EMOTES);
  fill(document.getElementById('agent-card-topics'), INTERACT_TOPICS);
  root.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button[data-action]') : null;
    if (b && cardId && interactWith(cardId, b.dataset.action)) closeAgentCard(); // like the Sims menu: the reply bubble above the character stays uncovered
  });
})();
