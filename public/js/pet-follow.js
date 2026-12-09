'use strict';

// ---------- the pet that follows AlifGunadi: where it stands and which way it faces (pure maths, no DOM) ----------
// Needs nav.js (navFree, navNearestFree). Everything is in world coordinates. The drawing and the per-frame update are in pet.js.

const PET_GAP = 30;        // how far from the owner the pet likes to stand
const PET_SLACK = 14;      // it only starts walking when it is farther than PET_GAP + PET_SLACK, so it does not shuffle for every step he takes
const PET_STOP = 4;        // a walk ends when the pet is within PET_GAP + PET_STOP of the owner
const PET_RING_STEPS = 8;  // places tried around the owner on each ring

// Places the pet could stand next to the owner: free cells on rings of PET_GAP and 2 * PET_GAP around him,
// the ones closest to the pet first (the inner ring is preferred). The caller tries them in order until one has a path.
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
  out.sort((a, b) => a.score - b.score);
  return out.map((c) => [c.x, c.y]);
}

// Is the pet far enough from the owner that it should walk to him?
function petNeedsWalk(pet, owner) {
  return Math.hypot(pet.x - owner.x, pet.y - owner.y) > PET_GAP + PET_SLACK;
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
