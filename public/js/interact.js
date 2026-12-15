'use strict';

// ---------- AlifGunadi and the other characters: social actions ----------
// The buttons live in the pop-up above the character (agent-card.js, popover.js, index.html): a wave, a high-five, coffee, a cheer, a hug, holding hands, coffee together, a flower and three questions. If he is not next to
// the character yet he walks up to it first (control.js) and the action plays when he arrives. The character answers in a bubble above its
// head, AlifGunadi shows the icon above his own, and both act the emotes out with their hands (a gift goes from his hand to the other's; actPose,
// chibi.js). Passive: somebody who has him close glances up and waves now and then. What is said and
// when: interact-logic.js. Every accepted action gives relationship points (relation.js: Stranger/Acquaintance/Close/Best friend); somebody closer answers warmer and glances
// up from further away and more often. Nothing changes a desk or a status and nothing is sent to the server. Needs control.js, scene.js, agent-card.js, relation.js.

const emotes = new Map();    // who shows it (a desk id, MAIN_ID for AlifGunadi) -> { icon, text, t0, ttl } (t0 may be in the future: the answer comes a moment later)
const lastAct = new Map();   // desk id -> when the last action on it was
let pendingAct = null;       // an action waiting for him to arrive: { id, actionId, at }
let actCount = 0;            // makes the answers rotate

const PENDING_MS = 30000;    // he must arrive within this time for the action to play
const ANSWER_DELAY_MS = 400; // the answer follows his action by this much (not with reduced motion)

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
  const now = performance.now(), d = deskMap.get(id) || {}, delay = reduced ? 0 : actAnswerDelay(actionId, ANSWER_DELAY_MS);
  const text = interactReply(actionId, id, d.status || a.status, ++actCount, relationTierOf(id)); // closer characters answer warmer (relation.js)
  // both act it out with their hands (actPose, drawn by chibi.js), after a bow to him that is still going on; the icons and the answer follow that start
  const start = bowActive(a.bowAt, now) ? a.bowAt + BOW_MS : now, m = mainAgent();
  if (!reduced && ACT_GESTURES[actionId]) {
    if (m) m.act = { id: actionId, who: 'giver', with: id, t0: start };
    a.act = { id: actionId, who: 'taker', with: MAIN_ID, t0: start };
  }
  emotes.set(MAIN_ID, { icon: act.icon, text: '', t0: start, ttl: delay + EMOTE_MS / 2 });
  emotes.set(id, { icon: act.icon, text, t0: start + delay, ttl: EMOTE_MS });
  lastAct.set(id, now);
  const topic = INTERACT_TOPICS.some((t) => t.id === actionId);
  noteRelation(id, topic ? 'topic' : 'emote', actionId); // the action was accepted (interactReady in interactWith): relationship points
  logChat(MAIN_ID, id, topic ? 'question' : 'action', topic ? act.label : act.icon + ' ' + act.label); // Chat tab (chatlog.js)
  logChat(id, MAIN_ID, 'reply', text);
  announce('AlifGunadi: ' + act.label + '. ' + roleOf(id).label + ': ' + text);
  requestRender();
  setTimeout(requestRender, start - now + delay + EMOTE_MS + 80); // clears it when nothing else is redrawing (reduced motion)
}

// Every frame (scene.js): who wakes up and who bows because he is close (there is no icon greeting any more: a character that meets him stops, stands and bows).
function updateReactions(now) {
  const m = mainAgent();
  if (!m || !isFinite(m.x) || !isFinite(m.y) || (typeof replayActive !== 'undefined' && replayActive)) return;
  updateWake(m, now);
  if (!reduced) updateBows(m, now);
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

// Somebody who comes within BOW_RADIUS of him stops at once, stands, turns to him and bows, once per meeting (it must have been BOW_REARM away to bow again), even
// when it was walking: agents.js holds a bowing character where it is and it goes on afterwards. Not with reduced motion. The bow itself is drawn by drawScene's
// drawAgent (o.bow, 0..2, characters.js) from `bowLevel` (interact-logic.js).
function updateBows(m, now) {
  for (const a of agents.values()) {
    if (a.id === MAIN_ID || !isFinite(a.x) || !isFinite(a.y)) continue;
    const dist = Math.hypot(a.x - m.x, a.y - m.y);
    if (bowRearm(dist)) a.bowArmed = true;
    else if (bowDue(dist, a.bowArmed) && !bowActive(a.bowAt, now)) {
      a.bowArmed = false;
      a.bowAt = now;
      setTimeout(requestRender, BOW_MS + 80); // clears the pose when nothing else is redrawing
    }
  }
}

// Every frame (scene.js): on his pantry break (a.order of kind 'pantry', stage-menu.js) he talks now and then with the person nearest to him in the lounge
// (pantryTalk, interact-logic.js): his line and the answer in bubbles and in the Chat tab. Returns at once unless he sits in the lounge on a break and an
// exchange is due; nobody near means a look again in two seconds. No relationship points: nobody chose this action.
function updatePantryTalk(now) {
  const m = mainAgent(), b = m && m.order && m.order.kind === 'pantry' ? m.order : null;
  if (!b || m.man || m.loc !== 'in the lounge' || now < b.talkAt || b.talks >= PANTRY_TALK_MAX || emotes.has(MAIN_ID)) return;
  if (typeof replayActive !== 'undefined' && replayActive) return;
  let best = null, bd = PANTRY_TALK_RADIUS;
  for (const o of agents.values()) {
    if (o === m || o.loc !== 'in the lounge' || emotes.has(o.id)) continue;
    const d = Math.hypot(o.x - m.x, o.y - m.y);
    if (d <= bd) { bd = d; best = o; }
  }
  if (!best) { b.talkAt = now + 2000; return; }
  const [line, reply] = pantryTalk(++b.talks, b.seed), delay = reduced ? 0 : PANTRY_TALK_REPLY_MS;
  emotes.set(MAIN_ID, { icon: '💬', text: line, t0: now, ttl: EMOTE_MS });
  emotes.set(best.id, { icon: '💬', text: reply, t0: now + delay, ttl: EMOTE_MS });
  logChat(MAIN_ID, best.id, 'question', line); // Chat tab (chatlog.js)
  logChat(best.id, MAIN_ID, 'reply', reply);
  b.talkAt = now + PANTRY_TALK_GAP_MS;
  requestRender();
  setTimeout(requestRender, delay + EMOTE_MS + 80); // clears the answer when nothing else is redrawing (reduced motion)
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
      b.textContent = x.label;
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
