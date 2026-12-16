'use strict';

// ---------- the walk to the arena: approach, then both walk to their marks on the lounge rug (page-local, no server) ----------
// Called by battle-duel.js: duelWalkTogether(id) takes the duel over (true) or declines (false, the duel then starts at once), duelWalkTick() runs from the
// watcher while the phase is approach or walk, duelWalkFinish(id) / duelWalkCancel(id) send both back. Ends in duelEnterTransition().
// Needs control.js (sendMain, commandApproach, commandHome), orders.js (beginOrdered, startWalk, orderGoBack, pathTo), interact.js (nearAgent).

const DUEL_APPROACH_TIMEOUT_MS = 20000;
const DUEL_WALK_TIMEOUT_MS = 20000;
const DUEL_MARK_REACH = 14; // world units: standing this close to a mark counts as being on it

function duelArenaMarks() {
  const g = layout && layout.lounge && layout.lounge.arena, nav = layout && layoutNav(layout);
  if (!g || !nav) return null;
  const me = navNearestFree(nav, g.me[0], g.me[1], 8), foe = navNearestFree(nav, g.foe[0], g.foe[1], 8);
  return me && foe ? { me, foe } : null;
}

function duelWalkTogether(agentId) {
  const a = agents.get(agentId), m = mainAgent(), marks = duelArenaMarks();
  if (!a || !m || !marks || !isFinite(a.x) || !isFinite(m.x)) return false;
  duel.marks = marks;
  duel.phaseAt = performance.now();
  if (nearAgent(agentId) && !(m.man && m.man.mode === 'walking')) { duelWalkBegin(); return true; }
  duel.phase = 'approach';
  if (!commandApproach(agentId)) { duel.phase = 'idle'; return false; }
  return true;
}

// Both set off for the arena. If either has no way there the duel starts where they stand.
function duelWalkBegin() {
  const a = agents.get(duel.agentId), m = mainAgent(), now = performance.now(), marks = duel.marks;
  duel.phase = 'walk'; duel.phaseAt = now;
  if (!a || !m || !marks || !pathTo(a, marks.foe[0], marks.foe[1]) || !pathTo(m, marks.me[0], marks.me[1])) { duelEnterTransition(); return; }
  startWalk(a, 'duel', marks.foe, now);
  if (a.man) { a.man.duel = true; a.man.until = 0; }
  sendMain('point', marks.me[0], marks.me[1]);
  if (m.man) m.man.duel = true;
  requestRender();
  if (reduced) duelWalkTick(); // nobody walks with reduced motion: both are on their marks already
}

const duelOnMark = (a, mark) => !!a && Math.hypot(a.x - mark[0], a.y - mark[1]) <= DUEL_MARK_REACH;
const duelStill = (a) => !!a && (!a.man || (!a.man.moving && a.man.mode !== 'walking' && a.man.mode !== 'returning'));

function duelWalkTick() {
  const now = performance.now(), id = duel.agentId, a = agents.get(id), m = mainAgent();
  if (duel.phase === 'approach') {
    if (nearAgent(id) && duelStill(m)) duelWalkBegin();
    else if (now - duel.phaseAt > DUEL_APPROACH_TIMEOUT_MS) duelCancel('timeout');
  } else if (duel.phase === 'walk') {
    if (duelOnMark(a, duel.marks.foe) && duelOnMark(m, duel.marks.me) && duelStill(a) && duelStill(m)) {
      if (a.man) a.man.until = 0; // it waits for the duel, not for the end of an order
      duelEnterTransition();
    } else if (now - duel.phaseAt > DUEL_WALK_TIMEOUT_MS) duelCancel('timeout');
  }
}

// Both go back where they belong (the duel is over, or it never started).
function duelWalkFinish(agentId) {
  const a = agents.get(agentId), m = mainAgent();
  if (a && a.man && a.man.duel) { a.man.duel = false; orderGoBack(a, performance.now()); }
  if (m && m.man && m.man.duel) { m.man.duel = false; if (typeof commandHome === 'function') commandHome(); }
}
function duelWalkCancel(agentId) { duelWalkFinish(agentId); }
