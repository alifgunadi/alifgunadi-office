'use strict';

// ---------- the pet: a small voxel dragon (an original design: obsidian scales, bone horns and spikes, glowing eyes) that always follows AlifGunadi ----------
// It is made of axis-aligned boxes drawn with box() (projection.js), so it turns with the camera and takes its place in the depth sort
// like any other item. It lives only in this page (nothing is sent to the server). Where it stands and which way it faces:
// pet-follow.js. It walks on the same navigation grid as AlifGunadi, so it goes round desks and through doors.

const PET_SPEED = 165;       // world units per second (a little faster than AlifGunadi, so it can catch up)
const PET_TRIES = 5;         // candidate places tried per plan
const PET_STRIDE = 0.11;
const PET_SPOT_DX = 70;       // its place in front of the desk is this far (times the desk scale) to the side of the middle, beside the name plate...
const PET_SPOT_NOSE = 36;    // ...and this much farther, because it faces the desk and its nose (about 40 long) must not cover the plate
const PET_SCALE = 1.25;      // the model below is built in small units; this makes it a good deal taller than a person at a desk

const pet = { ready: false, key: '', x: 0, y: 0, face: [0, 1], path: null, d: 0, moving: false, dist: 0, nextPlan: 0, goal: null };

const PET_COLORS = {
  body: '#3b3e52', dark: '#22242f', scale: '#5d2434', belly: '#a24f30', bellyLine: '#7d3a22', bone: '#eadfc6',
  wing: '#7a1f31', wingEdge: '#a82a3b', eye: '#ff4020', eyeCore: '#ffd84a', ember: '#ff7a1f',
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
    owner.spots = [[f[0] - PET_SPOT_DX * p.k - PET_SPOT_NOSE, f[1] + 6 * p.k], [f[0] + PET_SPOT_DX * p.k + PET_SPOT_NOSE, f[1] + 6 * p.k]];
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
  // the sort rectangle is the real footprint (tail to nose, a little wider than the body), not a small square: a long animal beside a desk
  // must be put in front of or behind the desk as a whole. Its tie-break key is the near corner of that footprint, not its middle: with the
  // middle, a pet in front of the desk and to the left of AlifGunadi could be drawn before the desk (the head vanished behind it).
  const fw = pet.face, rt = [-fw[1], fw[0]], S = PET_SCALE;
  const ca = [-52 * S, -14 * S], cb = [32 * S, 14 * S];
  const xa = pet.x + fw[0] * ca[0] + rt[0] * ca[1], ya = pet.y + fw[1] * ca[0] + rt[1] * ca[1];
  const xb = pet.x + fw[0] * cb[0] + rt[0] * cb[1], yb = pet.y + fw[1] * cb[0] + rt[1] * cb[1];
  const f = pjr(pet.x, pet.y, 0), vr = viewRect(Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb));
  return { x0: vr[0], x1: vr[2], y0: vr[1], y1: vr[3], k: P.s > 0 ? vr[2] + vr[3] : vr[3], sb: [f[0] - 84, f[1] - 104, f[0] + 84, f[1] + 20], draw: drawPet };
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
  const swing = walking ? Math.sin(phase) * 3.2 : 0;
  const bob = walking ? Math.abs(Math.sin(phase)) * 1.4 : Math.sin(t / 700) * 0.5;
  const flap = Math.sin(t / (walking ? 120 : 520)) * (walking ? 4.5 : 1.8);
  const sway = Math.sin(t / 420) * 3, snarl = Math.sin(t / 900) > 0.92 ? 1.4 : 0; // now and then the jaw drops a little

  // four legs (diagonal pairs swing together) ending in bone claws
  for (const [u0, sx] of [[5, 1], [-15, -1]]) {
    for (const s of [-1, 1]) {
      const v0 = s < 0 ? -9.5 : 4, v1 = s < 0 ? -4 : 9.5, sw = s * sx * swing;
      const front = sx > 0, len = front ? 7 : 9;
      add(u0 + sw, u0 + len + sw, v0, v1, 3.5, 15, C.body);
      add(u0 + len - 0.5 + sw, u0 + len + 3 + sw, v0 + 0.5, v1 - 0.5, 0, 3, C.bone);
    }
  }
  // body, chest plate with its ribs, belly
  add(-15, 14, -7.5, 7.5, 12 + bob, 27 + bob, C.body);
  add(14, 15.6, -5.5, 5.5, 13 + bob, 26 + bob, C.belly);
  for (const z of [16, 20, 24]) add(14, 16, -5.5, 5.5, z + bob, z + 1 + bob, C.bellyLine);
  add(-15, 14, -4.5, 4.5, 10.8 + bob, 12 + bob, C.belly);
  // spine ridge: scale plates with bone spikes, tall at the shoulders and shrinking towards the tail
  [[10, 5], [4, 6.5], [-2, 6], [-8, 5], [-13, 3.6]].forEach(([u, h]) => {
    add(u - 2, u + 2, -2.6, 2.6, 27 + bob, 28.4 + bob, C.scale);
    add(u - 1, u + 1, -1, 1, 28.4 + bob, 28.4 + h + bob, C.bone);
  });
  // neck rising in two steps, head, jaw, fangs, brow, glowing eyes, swept-back horns
  add(11, 18, -5, 5, 24 + bob, 34 + bob, C.body);
  add(14, 21, -4.6, 4.6, 32 + bob, 41 + bob, C.body);
  add(12, 20, -1.2, 1.2, 41 + bob, 44 + bob, C.bone);   // neck spike
  add(19, 27.5, -5, 5, 36 + bob, 44 + bob, C.body);      // the head
  add(27.5, 31.4, -3.6, 3.6, 37.4 + bob, 42.2 + bob, C.dark); // the snout
  add(26, 30.2, -3.2, 3.2, 34.4 - snarl + bob, 37.4 + bob, C.dark); // the lower jaw
  add(29.6, 30.6, -2.8, -1.6, 35.2 - snarl + bob, 38 + bob, C.bone); // fangs
  add(29.6, 30.6, 1.6, 2.8, 35.2 - snarl + bob, 38 + bob, C.bone);
  add(27.5, 29.8, -2, 2, 36.4 - snarl + bob, 37.6 + bob, C.ember);   // the glow in its mouth
  add(28, 31.6, -3.6, -0.6, 42.2 + bob, 43.6 + bob, C.scale);        // brow ridge: heavy and level, so it frowns
  add(28, 31.6, 0.6, 3.6, 42.2 + bob, 43.6 + bob, C.scale);
  for (const s of [-1, 1]) {
    const e0 = s < 0 ? -3.6 : 1.2, e1 = s < 0 ? -1.2 : 3.6;
    add(26.6, 31.8, e0, e1, 39.4 + bob, 41.4 + bob, C.eye);        // narrow slit, seen from the front
    add(26.6, 31.9, e0 + 0.7, e1 - 0.7, 39.8 + bob, 40.9 + bob, C.eyeCore);
    add(23, 27, s < 0 ? -5.8 : 5, s < 0 ? -5 : 5.8, 39.4 + bob, 41.4 + bob, C.eye); // seen from the side
    const h0 = s < 0 ? -4.8 : 2.6, h1 = s < 0 ? -2.6 : 4.8;
    add(15, 23, h0, h1, 44 + bob, 47 + bob, C.bone);               // horn base, rising
    add(8, 15, h0 + 0.5, h1 - 0.5, 46.5 + bob, 49.5 + bob, C.bone);
    add(2, 8, h0 + 1, h1 - 1, 49 + bob, 51.6 + bob, C.bone);       // its tip, far behind the head
  }
  // wings: big, angular, held up and open; dark spars on the edges, a barbed tip
  for (const s of [-1, 1]) {
    const w = (a, b) => (s < 0 ? [-b, -a] : [a, b]);
    const arm = w(7.5, 9.5), m1 = w(9.5, 12.5), m2 = w(12.5, 16 + flap * 0.5), m3 = w(16 + flap * 0.5, 19.5 + flap);
    add(2, 7, arm[0], arm[1], 27 + bob, 38 + bob, C.dark);                      // the arm bone
    add(-9, 5, m1[0], m1[1], 28 + bob, 36 + bob, C.wing);
    add(-9, 5, m1[0], m1[1], 35.2 + bob, 37 + bob, C.dark);
    add(-14, 0, m2[0], m2[1], 31 + bob, 41 + bob, C.wing);
    add(-14, 0, m2[0], m2[1], 40.2 + bob, 42 + bob, C.dark);
    add(-18, -5, m3[0], m3[1], 36 + bob + flap, 46 + bob + flap, C.wingEdge);
    add(-21, -12, m3[0] + (s < 0 ? -0.6 : 0.6), m3[1] + (s < 0 ? -0.6 : 0.6), 45 + bob + flap, 49 + bob + flap, C.bone); // the barb
  }
  // tail: long, tapering, with bone spikes and a blade at the end
  add(-24, -15, -4.4 + sway * 0.2, 4.4 + sway * 0.2, 14, 23, C.body);
  add(-33, -24, -3.4 + sway * 0.5, 3.4 + sway * 0.5, 13, 21, C.body);
  add(-41, -33, -2.6 + sway * 0.8, 2.6 + sway * 0.8, 12, 19, C.body);
  [[-20, 6], [-29, 5], [-37, 4]].forEach(([u, h], n) => add(u - 1, u + 1, -1 + sway * (0.2 + n * 0.3), 1 + sway * (0.2 + n * 0.3), 22 - n * 1.6 + 0, 22 - n * 1.6 + h * 0.6, C.bone));
  add(-47, -41, -3.8 + sway, 3.8 + sway, 12, 20, C.bone);   // the blade
  add(-52, -47, -1.4 + sway, 1.4 + sway, 14, 18, C.bone);   // its point

  if (SMOOTH_SHADING) floorBlob(pet.x, pet.y, fw, rt, 36 * S, 15 * S);
  else { const body = rect(-52, 31.9, -14, 14); groundShadow(body[0], body[1], body[2], body[3], 34 * S); }
  parts.sort((m, n) => m.k - n.k || m.z0 - n.z0);
  for (const p of parts) box(p.r[0], p.r[1], p.r[2], p.r[3], p.z0, p.z1, p.col, { noShadow: true, smooth: true });
}
