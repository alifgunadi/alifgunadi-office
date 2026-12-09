'use strict';

// ---------- the pet: a small voxel Charizard that always follows AlifGunadi ----------
// It is made of axis-aligned boxes drawn with box() (projection.js), so it turns with the camera and takes its place in the depth sort
// like any other item. It lives only in this page (nothing is sent to the server). Where it stands and which way it faces:
// pet-follow.js. It walks on the same navigation grid as AlifGunadi, so it goes round desks and through doors.

const PET_SPEED = 165;       // world units per second (a little faster than AlifGunadi, so it can catch up)
const PET_TRIES = 5;         // candidate places tried per plan
const PET_STRIDE = 0.11;
const PET_SCALE = 1.25;      // the model below is built in small units; this makes it a good deal taller than a person at a desk

const pet = { ready: false, key: '', x: 0, y: 0, face: [0, 1], path: null, d: 0, moving: false, dist: 0, nextPlan: 0, goal: null };

const PET_COLORS = {
  body: '#f2873a', dark: '#d96a1c', snout: '#f6a55a', belly: '#f8e3b0', bellyLine: '#e3c27d', claw: '#f3ead2',
  wing: '#2a8f9a', wingTip: '#52c0b6', flame: '#e63e2a', flameMid: '#f59a23', core: '#ffd84a', eye: '#1f2937', white: '#ffffff',
};

function petCumulative(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}

// The owner as the pet sees him. While he sits at his desk the pet likes to stand in the walkway in front of it, beside the name plate
// (not in front of it) and clear of the desk, where the desk does not hide it; the places behind his chair are mostly hidden by the desk.
// There it faces along the desk (see updatePet): facing him would push its head into the desk.
function petOwner(a) {
  const owner = { x: a.x, y: a.y, spots: null };
  const p = layout.byId.get(MAIN_ID);
  if (p && !a.man && a.s <= 0.5) {
    const f = deskFront(p);
    owner.spots = [[f[0] - 70 * p.k, f[1] + 6 * p.k], [f[0] + 70 * p.k, f[1] + 6 * p.k]];
  }
  return owner;
}

const petIsSpot = (owner, x, y) => !!owner.spots && owner.spots.some((s) => s[0] === x && s[1] === y);

// Put the pet beside the owner at once (first frame, a rebuilt floor, reduced motion, a long gap).
function petPlaceNear(g, owner) {
  const spot = petCandidates(g, { x: owner.x, y: owner.y + 1 }, owner)[0] || navNearestFree(g, owner.x, owner.y, 12);
  pet.x = spot ? spot[0] : owner.x;
  pet.y = spot ? spot[1] : owner.y;
  pet.path = null; pet.d = 0; pet.moving = false;
  pet.goal = { x: pet.x, y: pet.y, for: { x: owner.x, y: owner.y }, spot: petIsSpot(owner, pet.x, pet.y) };
}

function petPlan(g, owner, now) {
  const cands = petCandidates(g, pet, owner);
  for (let i = 0; i < Math.min(cands.length, PET_TRIES); i++) {
    const found = navFindPath(g, pet.x, pet.y, cands[i][0], cands[i][1]);
    if (!found) continue;
    const cum = petCumulative(found.pts);
    pet.path = { pts: found.pts, cum, total: cum[cum.length - 1] };
    pet.d = 0;
    pet.goal = { x: cands[i][0], y: cands[i][1], for: { x: owner.x, y: owner.y }, spot: petIsSpot(owner, cands[i][0], cands[i][1]) };
    pet.nextPlan = now + 350;
    return true;
  }
  pet.path = null;
  pet.nextPlan = now + 1500; // nowhere to go for now (he is boxed in): try again in a moment
  return false;
}

// Called every frame after updateAgents (scene.js).
function updatePet(dt, now, big) {
  const a = mainAgent();
  if (!a || !layout || !layout.byId.get(MAIN_ID) || !isFinite(a.x) || !isFinite(a.y)) { pet.ready = false; return; }
  const g = layoutNav(layout), key = layoutKey(layout), owner = petOwner(a);
  if (!pet.ready || pet.key !== key) {
    pet.ready = true; pet.key = key; pet.face = [0, 1];
    petPlaceNear(g, owner);
    return;
  }
  const far = petNeedsWalk(pet, owner) && !petSettled(pet, pet.goal, owner);
  if (reduced || big) { // no walking: it is simply there
    if (far) petPlaceNear(g, owner);
    pet.moving = false;
  } else {
    if (far && now >= pet.nextPlan && (!pet.path || !petSettledFor(owner))) petPlan(g, owner, now);
    if (pet.path && petArrived(pet, owner)) { pet.path = null; pet.moving = false; }
    if (pet.path) {
      const speed = PET_SPEED * (1 + Math.min(1, Math.hypot(pet.x - owner.x, pet.y - owner.y) / 300)); // it hurries when he is far away
      pet.d = Math.min(pet.path.total, pet.d + speed * dt);
      const q = samplePath(pet.path.pts, pet.path.cum, pet.d);
      pet.dist += Math.hypot(q.x - pet.x, q.y - pet.y);
      pet.x = q.x; pet.y = q.y;
      pet.face = petAxis(pet.face, q.dx, q.dy);
      pet.moving = true;
      if (pet.d >= pet.path.total) { pet.path = null; pet.moving = false; }
    } else {
      pet.moving = false;
    }
  }
  if (!pet.moving) {
    // standing: it looks at him, except at a spot in front of his desk, where it looks along the desk towards the middle of it
    const atSpot = pet.goal && pet.goal.spot && petSettled(pet, pet.goal, owner);
    pet.face = atSpot ? [owner.x >= pet.x ? 1 : -1, 0] : petAxis(pet.face, owner.x - pet.x, owner.y - pet.y);
  }
}

// Has the owner stayed where he was when the current goal was chosen?
const petSettledFor = (owner) => !!pet.goal && Math.hypot(owner.x - pet.goal.for.x, owner.y - pet.goal.for.y) <= PET_REPLAN;

// ---- drawing

// The item for the depth sort of render() in scene.js, or null while there is nothing to draw.
function petItem() {
  if (!pet.ready) return null;
  const f = pjr(pet.x, pet.y, 0), vc = viewXY(pet.x, pet.y), vr = viewRect(pet.x - 18, pet.y - 18, pet.x + 18, pet.y + 18);
  return { x0: vr[0], x1: vr[2], y0: vr[1], y1: vr[3], k: P.s > 0 ? vc[0] + vc[1] : vc[1], sb: [f[0] - 64, f[1] - 92, f[0] + 64, f[1] + 18], draw: drawPet };
}

function drawPet() {
  const fw = pet.face, rt = [-fw[1], fw[0]]; // forward and right in the world; the model is built in (u forward, v right, z up)
  const C = PET_COLORS, S = PET_SCALE;
  const parts = [];
  const rect = (u0, u1, v0, v1) => {
    const xa = pet.x + fw[0] * u0 * S + rt[0] * v0 * S, ya = pet.y + fw[1] * u0 * S + rt[1] * v0 * S;
    const xb = pet.x + fw[0] * u1 * S + rt[0] * v1 * S, yb = pet.y + fw[1] * u1 * S + rt[1] * v1 * S;
    return [Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(yb, ya)];
  };
  const add = (u0, u1, v0, v1, z0, z1, col) => {
    const r = rect(u0, u1, v0, v1), vr = viewRect(r[0], r[1], r[2], r[3]);
    parts.push({ r, z0: z0 * S, z1: z1 * S, col, k: P.s > 0 ? (vr[0] + vr[2] + vr[1] + vr[3]) / 2 : (vr[1] + vr[3]) / 2 });
  };

  const t = animT, walking = pet.moving;
  const phase = pet.dist * PET_STRIDE;
  const swing = walking ? Math.sin(phase) * 3.5 : 0;
  const bob = walking ? Math.abs(Math.sin(phase)) * 1.6 : Math.sin(t / 600) * 0.5;
  const flap = Math.sin(t / (walking ? 110 : 420)) * (walking ? 4 : 1.6);
  const sway = Math.sin(t / 380) * 3, flick = Math.sin(t / 90) * 2.2;

  // legs with claws, body, belly with its plates
  for (const s of [-1, 1]) {
    const v0 = s < 0 ? -10 : 3, v1 = s < 0 ? -3 : 10, sw = s * swing;
    add(-5 + sw, 6 + sw, v0, v1, 0, 11, C.dark);
    add(6 + sw, 9.5 + sw, v0 + 0.5, v1 - 0.5, 0, 3.2, C.claw);
  }
  add(-10, 10, -10, 10, 9 + bob, 32 + bob, C.body);
  add(10, 11.8, -7, 7, 10 + bob, 30 + bob, C.belly);
  for (const z of [14, 19, 24]) add(10, 12.1, -7, 7, z + bob, z + 1.2 + bob, C.bellyLine);
  // arms with claws
  for (const s of [-1, 1]) {
    const v0 = s < 0 ? -14 : 10, v1 = s < 0 ? -10 : 14;
    add(1, 8, v0, v1, 18 + bob, 28 + bob, C.body);
    add(8, 11, v0 + 0.8, v1 - 0.8, 19 + bob, 24 + bob, C.claw);
  }
  // neck, head, brow, snout, jaw, nostrils, horns, eyes
  add(4, 12, -5, 5, 30 + bob, 41 + bob, C.body);
  add(6, 18, -6.5, 6.5, 38 + bob, 51 + bob, C.body);
  add(16, 19.6, -6, 6, 49.5 + bob, 51.5 + bob, C.dark);
  add(18, 24, -4.2, 4.2, 39 + bob, 46.5 + bob, C.snout);
  add(17, 23, -3.8, 3.8, 37 + bob, 39 + bob, C.dark);
  add(24, 24.8, -2.4, -1.2, 43 + bob, 44.6 + bob, C.eye);
  add(24, 24.8, 1.2, 2.4, 43 + bob, 44.6 + bob, C.eye);
  for (const s of [-1, 1]) {
    const v0 = s < 0 ? -5.2 : 2, v1 = s < 0 ? -2 : 5.2, p0 = s < 0 ? -5 : 3.4, p1 = s < 0 ? -3.4 : 5;
    add(18, 18.9, v0, v1, 45.5 + bob, 49.5 + bob, C.white);       // the eye
    add(18, 19.5, p0, p1, 46 + bob, 49 + bob, C.eye);               // the pupil
    add(13, 16.5, s < 0 ? -7.4 : 6.5, s < 0 ? -6.5 : 7.4, 45 + bob, 49 + bob, C.eye); // seen from the side
    const h0 = s < 0 ? -5.5 : 3, h1 = s < 0 ? -3 : 5.5;
    add(-2, 8, h0, h1, 51 + bob, 54 + bob, C.dark);                 // horn
    add(-5, -2, h0 + 0.4, h1 - 0.4, 53 + bob, 56 + bob, C.dark);   // its tip
  }
  // wings: a V on the back, three steps outwards, each with a dark spar on its top edge
  for (const s of [-1, 1]) {
    const w = (a, b) => (s < 0 ? [-b, -a] : [a, b]);
    const lo = w(10, 12), mid = w(12, 14), tip = w(14 + flap * 0.4, 16 + flap * 0.4);
    add(-13, 5, lo[0], lo[1], 24 + bob, 37 + bob, C.wing);
    add(-13, 5, lo[0], lo[1], 36.2 + bob, 38 + bob, C.dark);
    add(-12, 2, mid[0], mid[1], 34 + bob, 45 + bob, C.wing);
    add(-12, 2, mid[0], mid[1], 44 + bob, 45.8 + bob, C.dark);
    add(-11, -1, tip[0], tip[1], 43 + bob, 52 + bob + flap, C.wingTip);
    add(-11, -1, tip[0], tip[1], 51 + bob + flap, 53 + bob + flap, C.dark);
  }
  // tail rising towards the flame at its end
  add(-22, -10, -4.5 + sway * 0.3, 4.5 + sway * 0.3, 9, 18, C.body);
  add(-31, -22, -3.6 + sway * 0.6, 3.6 + sway * 0.6, 10, 18, C.body);
  add(-39, -31, -2.8 + sway, 2.8 + sway, 12, 20, C.dark);
  add(-46, -39, -4 + sway, 4 + sway, 14, 25 + flick, C.flame);
  add(-45, -40, -2.8 + sway, 2.8 + sway, 14, 30 + flick * 1.3, C.flameMid);
  add(-44, -41, -1.6 + sway, 1.6 + sway, 14, 34 + flick * 1.6, C.core);

  if (SMOOTH_SHADING) floorBlob(pet.x, pet.y, fw, rt, 36 * S, 15 * S);
  else { const body = rect(-46, 24.8, -14, 14); groundShadow(body[0], body[1], body[2], body[3], 34 * S); }
  parts.sort((m, n) => m.k - n.k || m.z0 - n.z0);
  for (const p of parts) box(p.r[0], p.r[1], p.r[2], p.r[3], p.z0, p.z1, p.col, { noShadow: true, smooth: true });
}
