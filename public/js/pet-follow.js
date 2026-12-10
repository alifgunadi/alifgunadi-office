'use strict';

// ---------- the pet that follows AlifGunadi: where it stands and which way it faces (pure maths, no DOM) ----------
// Needs nav.js (navFree, navNearestFree). Everything is in world coordinates. The drawing and the per-frame update are in pet.js.

const PET_GAP = 30;        // how far from the owner the pet likes to stand
const PET_SLACK = 14;      // it only starts walking when it is farther than PET_GAP + PET_SLACK, so it does not shuffle for every step he takes
const PET_STOP = 4;        // a walk ends when the pet is within PET_GAP + PET_STOP of the owner
const PET_RING_STEPS = 8;  // places tried around the owner on each ring
const PET_REPLAN = 48;     // a place chosen for the owner is dropped when he has moved this far from where he was then
const PET_SPOT_BONUS = 120; // owner.spots (places the pet likes, e.g. beside the walkway in front of his desk while he sits) win over a ring place that is up to this much nearer to the pet

// Places the pet could stand next to the owner: owner.spots (optional [[x, y], ...]) and free cells on rings of PET_GAP and 2 * PET_GAP
// around him, the ones closest to the pet first (the inner ring is preferred). The caller tries them in order until one has a path.
function petCandidates(g, pet, owner) {
  const out = [], seen = new Set();
  for (const ring of [1, 2]) {
    for (let i = 0; i < PET_RING_STEPS; i++) {
      const t = (i / PET_RING_STEPS) * Math.PI * 2;
      const x = owner.x + Math.cos(t) * PET_GAP * ring, y = owner.y + Math.sin(t) * PET_GAP * ring;
      if (!navFree(g, x, y)) continue;
      const key = Math.floor(x / g.cell) + ':' + Math.floor(y / g.cell);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ x, y, score: Math.hypot(x - pet.x, y - pet.y) + (ring > 1 ? 40 : 0) });
    }
  }
  for (const [x, y] of owner.spots || []) {
    if (!navFree(g, x, y)) continue;
    const key = Math.floor(x / g.cell) + ':' + Math.floor(y / g.cell);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ x, y, score: Math.hypot(x - pet.x, y - pet.y) - PET_SPOT_BONUS });
  }
  out.sort((a, b) => a.score - b.score);
  return out.map((c) => [c.x, c.y]);
}

// Is the pet far enough from the owner that it should walk to him?
function petNeedsWalk(pet, owner) {
  return Math.hypot(pet.x - owner.x, pet.y - owner.y) > PET_GAP + PET_SLACK;
}

// Is the pet standing at the place it chose (goal = { x, y, for: { x, y } }) for an owner who has not moved away from where he was then?
// Then it stays, even when that place is farther than PET_GAP + PET_SLACK from him (in front of his desk, say).
function petSettled(pet, goal, owner) {
  return !!goal && Math.hypot(pet.x - goal.x, pet.y - goal.y) <= 6 && Math.hypot(owner.x - goal.for.x, owner.y - goal.for.y) <= PET_REPLAN;
}

// Is it close enough that a walk in progress should end?
function petArrived(pet, owner) {
  return Math.hypot(pet.x - owner.x, pet.y - owner.y) <= PET_GAP + PET_STOP;
}

// A direction snapped to a world axis ([1, 0], [-1, 0], [0, 1] or [0, -1]). The current axis is kept unless the new direction
// clearly points along the other one, so a diagonal path does not make the pet flicker between two ways of facing.
function petAxis(cur, dx, dy) {
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax < 0.001 && ay < 0.001) return cur;
  const alongX = cur[0] !== 0;
  if (alongX && ay > ax * 1.3) return [0, Math.sign(dy)];
  if (!alongX && ax > ay * 1.3) return [Math.sign(dx), 0];
  return alongX ? [Math.sign(dx) || cur[0], 0] : [0, Math.sign(dy) || cur[1]];
}

// ---- riding: the moment AlifGunadi moves to another place he gets on the dragon and it flies with him

const PET_FLY_Z = 22;       // how high (model units) it flies above the floor
const PET_FLY_BOOST = 2.4;  // on the dragon he moves this many times as fast as on foot (reached once it is fully in the air)
const PET_FLY_RATE = 4;     // lift per second: take-off and landing last a quarter of a second

// Is the agent on its way somewhere? `a` is the agent record: under manual control (a.man) only a walk counts; otherwise a trip between
// desk and lounge (a.dir) or a stroll between lounge seats (a.st).
function petOwnerMoving(a) {
  if (!a) return false;
  return a.man ? a.man.mode === 'walking' : (a.dir !== 0 || !!a.st);
}

// How long the dragon takes to fly to him and take him on: a quarter of a second when it is next to him, up to 0.9 s from across the floor.
function petRideSecs(dist) {
  return Math.min(0.9, Math.max(0.22, dist / 700));
}

// How many times faster than walking he goes while the dragon has this much lift (0..1): it speeds up as it takes off.
function petFlySpeed(lift) {
  return 1 + (PET_FLY_BOOST - 1) * petRideEase(lift);
}

// 0..1 -> 0..1, fast at first and settling (the hop onto its back, the dragon gliding under him, take-off and landing).
function petRideEase(t) {
  const u = Math.min(1, Math.max(0, t));
  return 1 - (1 - u) * (1 - u);
}
