'use strict';

// ---------- drawing the scene ----------

// ride (optional, { z, face }): he sits on the dragon, which draws him (pet.js), looking the way it faces, his seat z high above the floor.
function drawAgent(a, p, ride) {
  const role = roleOf(a.id), g = layout.lounge, slot = a.slot >= 0 ? g.slots[a.slot] : null;
  const st = (deskMap.get(a.id) || {}).status || a.status;
  const atDesk = a.s <= 0.5, inLounge = !!slot && !a.st && a.s >= a.total - 0.5;
  const ch = a.chat;
  let pose = 'walk', z = 0, face = 'front', anim = null, side = false, flip = a.flip;
  if (atDesk) {
    pose = 'sit'; z = SEAT; flip = false;
    if (st === 'working') anim = 'type';
    if (P.rot !== 0) { const f = facingOf(0, 1); face = f.face; side = f.side; flip = f.flip; } // the desk's owner faces the desk (+y)
  } else if (inLounge) {
    pose = slot.z > 0 ? 'sit' : 'stand'; z = slot.z; face = slot.face; flip = false;
    anim = slot.anim === 'chat' ? (ch && ch.speak ? 'chat' : null) : slot.anim;
    if (slot.side) { side = true; flip = slot.flipFace; }
    if (P.rot !== 0) {
      const f = slot.side ? facingOf(slot.flipFace ? -1 : 1, 0) : facingOf(0, slot.face === 'back' ? -1 : 1);
      face = f.face; side = f.side; flip = f.flip;
    }
  } else if (a.st) {
    const from = g.slots[a.slot].z, to = g.slots[a.st.to].z;
    z = Math.max(from * Math.max(0, 1 - a.st.p / 14), to * Math.max(0, 1 - (a.st.len - a.st.p) / 14));
  } else if (a.s < 18) {
    z = SEAT * (1 - a.s / 18);
  } else if (slot && slot.z > 0 && a.total - a.s < 18) {
    z = slot.z * (1 - (a.total - a.s) / 18);
  }
  if (a.man) { // AlifGunadi under manual control: walking, or standing and looking where he is heading
    pose = a.man.moving ? 'walk' : 'stand'; z = 0; anim = null; face = 'front'; side = false;
    if (!a.man.moving) { const f = facingOf(a.man.facing[0], a.man.facing[1]); face = f.face; side = f.side; flip = f.flip; } else flip = a.flip;
  }
  if (ride) { pose = 'sit'; z = ride.z; anim = null; const f = facingOf(ride.face[0], ride.face[1]); face = f.face; side = f.side; flip = f.flip; }
  // a bow to AlifGunadi (interact.js): whoever sits at a desk stands up, whoever walks stops; they stand facing him and bow (o.bow 0..2, characters.js)
  let bow = 0;
  const bowNow = performance.now();
  if (a.bowAt && !reduced && !ride && bowActive(a.bowAt, bowNow)) {
    bow = bowLevel(bowNow - a.bowAt);
    if ((pose === 'sit' && atDesk) || pose === 'walk') { pose = 'stand'; z = 0; } // stands up from the desk, or stops on its way
    const m = mainAgent();
    if (pose === 'stand' && m && isFinite(m.x) && isFinite(m.y)) {
      anim = null;
      const f = facingOf(m.x - a.x, m.y - a.y);
      face = f.face; side = f.side; flip = f.flip;
    }
  }
  // a social emote (interact.js): the hands act it out (o.act, chibi.js); whoever walks stops, whoever stands turns to the other one, a seated one stays
  // seated. Not once he walks off (the others are held where they are, agents.js).
  const act = a.act && !reduced && !ride && !bow && !(a.id === MAIN_ID && a.man && a.man.moving) ? actPose(a.act.id, a.act.who, bowNow - a.act.t0) : null;
  if (act) {
    if (pose === 'walk') { pose = 'stand'; z = 0; }
    anim = null;
    const o2 = agents.get(a.act.with);
    if (pose === 'stand' && o2 && isFinite(o2.x) && isFinite(o2.y)) { const f = facingOf(o2.x - a.x, o2.y - a.y); face = f.face; side = f.side; flip = f.flip; }
  }
  // walking toward or away from the viewer shows the front or the back (four directions, like the sprites it imitates); sideways keeps the profile
  let walk4 = false;
  if (pose === 'walk' && !ride && CHIBI_LOOK) {
    const g = viewDir(a.hdx || 0, a.hdy || 0), ax = Math.abs(g[0]), ay = Math.abs(g[1]);
    if (ax + ay > 0.01) { // a clear lead is needed to change between the two, so a diagonal path does not flicker
      if (a.f4 === 'v' ? ax > ay * 1.4 : ay > ax * 1.4) a.f4 = a.f4 === 'v' ? 's' : 'v';
      if (a.f4 === 'v') a.f4s = g[1] < 0 ? -1 : 1;
    }
    if (a.f4 === 'v') { walk4 = true; side = false; flip = false; face = (a.f4s || 1) > 0 ? 'front' : 'back'; }
  }
  // away from the desk a person is drawn at AWAY_SCALE, as in the design (the station shows its seated owner close up); the change follows the first steps
  const away = a.man || ride ? 1 : Math.min(1, Math.max(0, a.s / 18)), k = p.k * P.cs * (1 - (1 - AWAY_SCALE) * away);
  const v = pj(a.x, a.y, z);
  const emo = emotionOf(a, { status: st, atDesk: atDesk && a.id !== MAIN_ID && !awakeActive(a.wakeUntil, performance.now()), inLounge, slotAnim: inLounge ? slot.anim : null, chatLaugh: !!(ch && ch.laugh), reacting: !!(a.react && performance.now() < a.react.until), reduced, recentFail: failSad(a.id) }); // atDesk is false for AlifGunadi (he never dozes at his own desk) and for somebody he woke up in the last two minutes (no sleepy face). recentFail: its work just ended on a failure (noteFailMoods)
  shading = SMOOTH_SHADING && !CHIBI_LOOK; inking = CHIBI_LOOK; shadeFlip = !!flip;
  try { drawChar(role, v[0], v[1], {
    pose, face, anim, side, flip, walk4, bow, act, ph: a.s * STRIDE + (a.st ? a.st.p * STRIDE : 0) + (a.man ? a.man.dist * STRIDE : 0), t: animT, seed: a.seed, k,
    status: st, emo,
    speak: !!(ch && ch.speak), look: ch ? ch.look : (a.react && performance.now() < a.react.until ? a.react.look : 0), // a glance up at him (interact.js)
    laugh: !!(ch && ch.laugh), nod: !!(ch && ch.nod),
  }, a); } finally { shading = false; inking = false; } // the flat helpers are for everything else on the page
}

// Whose work just ended on a failure (failEndOf, emotion-logic.js): id -> until when (Date.now() time) that person looks sad. Worked out once per state
// message (rebuildDesks in net.js), never per frame. In a replay the clock is the time of the entry being played, so its failures show too.
const failMood = new Map();
let failMoodTimer = 0;
function noteFailMoods(list) {
  failMood.clear();
  const log = serverState && Array.isArray(serverState.log) ? serverState.log : [];
  const cur = replayActive ? replayEntries[replayIdx] : null, now = Date.now(), ref = cur && typeof cur.t === 'number' ? cur.t : now;
  let soonest = Infinity;
  for (const d of list) {
    const end = failEndOf(log, d.id), left = end ? Math.min(FAIL_SAD_MS, end + FAIL_SAD_MS - ref) : 0; // capped: a clock ahead of ours does not make it longer
    if (left > 0) { failMood.set(d.id, now + left); soonest = Math.min(soonest, left); }
  }
  clearTimeout(failMoodTimer); failMoodTimer = 0;
  if (soonest < Infinity) failMoodTimer = setTimeout(requestRender, soonest + 50); // the face changes back even when nothing else draws (reduced motion)
}
const failSad = (id) => (failMood.get(id) || 0) > Date.now();

// Which way a character looks on screen when it faces a world direction: toward the viewer, away, or sideways (flip = left).
function facingOf(fx, fy) {
  const g = viewDir(fx, fy);
  if (g[1] > 0) return { face: 'front', side: false, flip: false };
  if (g[1] < 0) return { face: 'back', side: false, flip: false };
  return { face: 'front', side: true, flip: g[0] < 0 };
}

function safe(fn) {
  ctx.save();
  try { fn(); } catch (err) { warnOnce(err); } finally { ctx.restore(); }
}

function drawOverlays(cssW) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  shadowK = dpr;
  noShadow();
  ctx.globalAlpha = 1;
  const list = [];
  for (const a of agents.values()) if (isFinite(a.hx) && isFinite(a.hy)) list.push(a);
  list.sort((m, n) => m.hy - n.hy);

  // hovered agent (frontmost under the pointer)
  let hover = null;
  if (mouse) {
    for (const a of list) {
      const r = a.hitR;
      if (r && mouse.x >= r.x && mouse.x <= r.x + r.w && mouse.y >= r.y && mouse.y <= r.y + r.h) {
        if (!hover || a.fy > hover.fy) hover = a;
      }
    }
  }

  const hitOf = (r, ignore) => (list.some((o) => o !== ignore && o.hitR && overlapsRect(r, o.hitR)));
  const draws = [], bubbles = [], tags = [];
  const takenTags = [];
  let hoverTag = null;
  const MAX_TAGS = 3;

  for (const a of list) {
    const cx = Math.max(40, Math.min(a.hx * sc, cssW - 40));
    if (a.s > 0.5) {
      // away from the desk: no marker above the head (the design); the look of each person tells them apart, a hover or focus shows the name
      if (a.man && a.man.mode === 'conversing' && !emotes.has(a.id)) {
        draws.push(() => speechIcon(cx, a.hy * sc - 60, '💬'));
      } else if (emotes.has(a.id) && a.loc === 'in the lounge') {
        // an answer is above the head (drawEmotes): no TV, arcade or chat icon in the same place
      } else if (a.loc === 'in the lounge' && a.slot >= 0 && layout.lounge.slots[a.slot] && /^(watch|game)$/.test(layout.lounge.slots[a.slot].anim || '') && (reduced || ((animT / 1000 + a.seed) % 9) < 3)) {
        const game = layout.lounge.slots[a.slot].anim === 'game';
        draws.push(() => speechIcon(cx, a.hy * sc - 60, game ? '🎮' : '📺')); // on the sofa in front of the TV, or at an arcade machine
      } else if (a.chat && a.chat.speak && a.loc === 'in the lounge') {
        const icon = a.chat.icon;
        draws.push(() => speechIcon(cx, a.hy * sc - 60, icon));
      }
      continue;
    }
    // the status bubble of the design beside the head (town-style.js); the activity itself is in the log and the agent's pop-up
    const d = deskMap.get(a.id) || {}, st = d.status;
    const bs = STATION_PX * sc * ((layout.byId.get(a.id) || {}).k || 1);
    const bx = Math.min(a.hx * sc + 16 * bs, cssW - 28 * bs - 4), by = Math.max(2, a.hy * sc);
    if (st === 'working' || st === 'waiting' || st === 'done') {
      const bang = st !== 'waiting' || reduced || Math.floor(animT / 500) % 2 === 0 ? 1 : 0.25;
      bubbles.push(() => { drawStatusBubble(st, bx, by, bs, bang); queueBadge(bx + 14 * bs, by, 28 * bs, a.id); });
    } else if (st === 'idle' && a.id !== MAIN_ID && !awakeActive(a.wakeUntil, performance.now())) { // AlifGunadi does not sleep at his desk
      bubbles.push(() => drawStatusBubble('idle', bx, by, bs, 1));
    }
  }
  if (focusId) {
    const fa = agents.get(focusId);
    if (fa && isFinite(fa.hx) && isFinite(fa.hy)) {
      const frole = roleOf(fa.id);
      const fx = Math.max(40, Math.min(fa.hx * sc, cssW - 40));
      tags.push(() => tag(frole, fx, Math.max(22, fa.hy * sc - 44)));
    }
  }
  for (const group of [draws, bubbles, tags]) for (const f of group) safe(f);
  safe(() => drawPetCare(cssW)); // the dragon's answer (pet-care.js)
  safe(() => drawReceptionCare(cssW)); // the receptionist's answer (reception.js)
  safe(() => drawEmotes(cssW)); // the answers of the social actions (interact.js)
  if (hoverTag) safe(hoverTag);
  const cursor = canvasCursor();
  if (canvas.style.cursor !== cursor) canvas.style.cursor = cursor;
}

function measureStage() {
  const cs = getComputedStyle(stage);
  availW = Math.max(0, stage.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
  availH = Math.max(0, stage.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom));
  layoutDirty = true;
  requestRender();
}
// A resize clears the canvas, so redraw right away instead of waiting for an animation frame
// (frames do not run for a covered window, and with reduced motion nothing else would redraw it).
const onStageResize = () => { measureStage(); renderNow(); };
if (window.ResizeObserver) new ResizeObserver(onStageResize).observe(stage);
window.addEventListener('resize', onStageResize);

// Make sure the web font is ready for canvas text (frames redraw continuously, so it appears once loaded).
if (document.fonts && document.fonts.load) {
  Promise.all([document.fonts.load('700 13px Nunito'), document.fonts.load('800 13px Nunito')]).then(renderNow, () => { });
}

let warned = false;
function warnOnce(err) {
  if (warned) return;
  warned = true;
  console.error('Canvas draw error', err);
}

let sizedKey = '';
function render(t) {
  if (availW == null) measureStage();
  // the isometric floor plan at every width: it is scaled to fit the stage (a phone shows the whole floor, small), and the camera turns on it
  const cols = 0;
  if (layoutDirty || !layout || layout.rot !== camera.rot || layout.walls !== camera.walls) {
    layout = buildLayout(desks, cols);
    layoutDirty = false;
    cameraLayoutChanged(); // the controls depend on the layout mode
  }
  const sw = layout.sceneW;
  let cssW;
  if (cols) {
    cssW = Math.round(Math.max(sw, Math.min(availW, sw * 1.6)) * camera.zoom);
  } else {
    // wide: fit the projected bounding box into the stage (width and height) so nothing scrolls
    const byW = availW / sw;
    const byH = availH > TOP_PAD + 200 ? (availH - TOP_PAD) / layout.sceneH : Infinity;
    cssW = Math.round(sw * Math.max(MIN_FIT, Math.min(byW, byH, 1.35)) * camera.zoom); // zoom is a multiple of the fit-to-window size
  }
  if (cssW <= 0) return;
  sc = cssW / sw;
  const cssH = Math.round(layout.sceneH * sc + TOP_PAD);
  dpr = Math.max(1, window.devicePixelRatio || 1);
  if (cssW * cssH * dpr * dpr > MAX_CANVAS_PIXELS) dpr = Math.max(1, Math.sqrt(MAX_CANVAS_PIXELS / (cssW * cssH)));
  const pw = Math.round(cssW * dpr), ph = Math.round(cssH * dpr);
  if (canvas.width !== pw || canvas.height !== ph) { canvas.width = pw; canvas.height = ph; }
  const key = cssW + 'x' + cssH;
  if (key !== sizedKey) {
    canvas.style.width = cssW + 'px'; canvas.style.height = cssH + 'px'; sizedKey = key;
    restoreCenter(); // keep the middle of what the user was looking at after a turn or zoom
    drawMinimap();
  }
  P.ox = layout.ox;
  P.oy = layout.oy + TOP_PAD / sc;

  const gap = lastT ? t - lastT : 0;
  const dt = Math.min(100, Math.max(0, gap)) / 1000;
  lastT = t;
  animT = reduced ? 0 : t;
  try { updateAgents(dt, t, gap > 2000); } catch (err) { warnOnce(err); }
  try { updatePet(dt, t, gap > 2000); } catch (err) { warnOnce(err); }
  try { updateReception(t); } catch (err) { warnOnce(err); }
  try { computeChat(animT); } catch (err) { warnOnce(err); }
  try { updateReactions(t); } catch (err) { warnOnce(err); }
  try { updatePantryTalk(t); } catch (err) { warnOnce(err); } // his small talk on a pantry break (interact.js)
  refreshAria();

  const cached = renderCacheStep(pw, ph); // the floors, the ground and the static furniture as bitmaps (render-cache.js)
  drawStaticBase(cached, pw, ph);
  safe(() => drawWalkMark(t)); // on the floor, under the people and the furniture (control.js)

  const list = layout.items.slice();
  for (const a of agents.values()) {
    const p = layout.byId.get(a.id);
    if (!p || (a.id === MAIN_ID && pet.ride)) continue; // while he rides, the dragon draws him (pet.js)
    const f = pjr(a.x, a.y, 0), ck = p.k * P.cs;
    const vc = viewXY(a.x, a.y), vr = viewRect(a.x - 8, a.y - 5, a.x + 8, a.y + 5);
    list.push({
      x0: vr[0], x1: vr[2], y0: vr[1], y1: vr[3], k: P.s > 0 ? vc[0] + vc[1] : vc[1],
      sb: [f[0] - 22 * ck, f[1] - 70 * ck - 12, f[0] + 22 * ck, f[1] + 10], draw: () => drawAgent(a, p),
    });
  }
  const petIt = petItem();
  if (petIt) list.push(petIt);
  const rcIt = receptionItem(); // the receptionist of the Lobby (reception.js)
  if (rcIt) list.push(rcIt);
  for (const it of depthSort(list)) drawSortedItem(it);
  for (const f of layout.tags) safe(f); // extra overlays that must be drawn last (none at the moment; desk name plaques are part of the desk)
  safe(() => drawNavMarks(t));
  safe(() => drawFlights(performance.now()));
  drawOverlays(cssW);
  safe(drawHoverTip);
  if (charPopOpen) placeCharPopover(); // the pop-up above a character follows it (popover.js); nothing while none is open
}

// Render loop: runs only while the page is visible. With reduced motion nothing animates, so it draws on demand
// (a state change, resize, pointer move) plus a slow tick for the idle-to-lounge timer. When no agent is working
// or walking the animation is light (the people are bitmaps that change four times a second), so it is drawn at about 10 fps; while something moves at about 30 fps.
let rafId = 0, lastDraw = 0, dirty = true, lastBusy = true;
let duelCoversOffice = false; // the duel screen is open (battle-duel.js): the office is not drawn, but state messages are still applied
const FRAME_MS_NOW = 15, FRAME_MS_BUSY = 30, FRAME_MS_IDLE = 90; // least time between two frames (a frame is drawn on the first display refresh after it)
function requestRender() {
  dirty = true;
  if (!booted) return;
  if (!rafId && !document.hidden && !duelCoversOffice) rafId = requestAnimationFrame(frame);
}
function renderNow() {
  if (duelCoversOffice) return;
  if (!booted || document.hidden) { requestRender(); return; }
  dirty = true;
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  frame(performance.now());
}
function isBusy() {
  // walking (a.dir/a.st on its route or stroll, a.man.moving under his control (control.js), which never sets a.dir), bowing or acting out an emote;
  // a character that only types at its desk is drawn at the slow rate
  for (const a of agents.values()) if (a.dir !== 0 || a.st || (a.man && a.man.moving) || bowActive(a.bowAt, performance.now()) || actActive(a.act, performance.now())) return true;
  return pet.moving || !!pet.ride || flights.length > 0 || emotes.size > 0 || pet.joy > performance.now() || petCareActive(performance.now());
}
function frame(t) {
  rafId = 0;
  if (!booted || document.hidden) return;
  applyPending();
  if (duelCoversOffice) return;
  if (reduced && !dirty) return;
  // ~30 fps while something moves (a click, a resize or a state change draws at once), ~10 fps when nothing does
  if (!reduced && t - lastDraw < (dirty ? FRAME_MS_NOW : lastBusy ? FRAME_MS_BUSY : FRAME_MS_IDLE)) { rafId = requestAnimationFrame(frame); return; }
  dirty = false;
  lastDraw = t;
  try { render(t); } catch (err) { warnOnce(err); }
  lastBusy = isBusy();
  if (!reduced) rafId = requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  } else {
    lastT = 0; // the gap while hidden must not become one huge animation step
    requestRender();
  }
});
setInterval(() => { if (reduced) requestRender(); }, 1000);

function orderDesks(map) {
  const known = Object.keys(ROLES).filter((id) => hasOwn(map, id) && map[id]).map((id) => map[id]);
  const guests = Object.values(map).filter((d) => d && !hasOwn(ROLES, d.id)).sort((a, b) => String(a.id).localeCompare(String(b.id)));
  // the Guests room always has somebody at a desk: while no real guest is there, a visitor (local to the page, not an agent) sits in it
  if (!guests.length) guests.push(visitorDesk());
  return known.concat(guests);
}
