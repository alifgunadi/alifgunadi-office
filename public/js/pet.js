'use strict';

// ---------- the pet: a small voxel Charizard that always follows AlifGunadi ----------
// It is made of axis-aligned boxes drawn with box() (projection.js), so it turns with the camera and takes its place in the depth sort
// like any other item. It lives only in this page (nothing is sent to the server). Where it stands and which way it faces:
// pet-follow.js. It walks on the same navigation grid as AlifGunadi, so it goes round desks and through doors.

const PET_SPEED = 165;       // world units per second (a little faster than AlifGunadi, so it can catch up)
const PET_REPLAN = 48;       // plan again when the owner has moved this far from where the last plan was made for
const PET_TRIES = 5;         // candidate places tried per plan
const PET_STRIDE = 0.11;

const pet = { ready: false, key: '', x: 0, y: 0, face: [0, 1], path: null, d: 0, moving: false, dist: 0, nextPlan: 0, planFor: null };

const PET_COLORS = {
  body: '#f08a30', dark: '#d9701f', snout: '#f5a051', belly: '#f6dfa6',
  wing: '#2f8f95', wingTip: '#4cb3ae', flame: '#e8452c', core: '#f9c935', eye: '#1f2937',
};

function petCumulative(pts) {
  const cum = [0];
  for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  return cum;
}

// Put the pet beside the owner at once (first frame, a rebuilt floor, reduced motion, a long gap).
function petPlaceNear(g, owner) {
  const spot = petCandidates(g, { x: owner.x, y: owner.y + 1 }, owner)[0] || navNearestFree(g, owner.x, owner.y, 12);
  pet.x = spot ? spot[0] : owner.x;
  pet.y = spot ? spot[1] : owner.y;
  pet.path = null; pet.d = 0; pet.moving = false; pet.planFor = null;
}

function petPlan(g, owner, now) {
  const cands = petCandidates(g, pet, owner);
  for (let i = 0; i < Math.min(cands.length, PET_TRIES); i++) {
    const found = navFindPath(g, pet.x, pet.y, cands[i][0], cands[i][1]);
    if (!found) continue;
    const cum = petCumulative(found.pts);
    pet.path = { pts: found.pts, cum, total: cum[cum.length - 1] };
    pet.d = 0;
    pet.planFor = { x: owner.x, y: owner.y };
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
  const g = layoutNav(layout), key = layoutKey(layout), owner = { x: a.x, y: a.y };
  if (!pet.ready || pet.key !== key) {
    pet.ready = true; pet.key = key; pet.face = [0, 1];
    petPlaceNear(g, owner);
    return;
  }
  const far = petNeedsWalk(pet, owner);
  if (reduced || big) { // no walking: it is simply there
    if (far) petPlaceNear(g, owner);
    pet.moving = false;
  } else {
    if (far && now >= pet.nextPlan && (!pet.path || Math.hypot(owner.x - pet.planFor.x, owner.y - pet.planFor.y) > PET_REPLAN)) petPlan(g, owner, now);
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
  if (!pet.moving) pet.face = petAxis(pet.face, owner.x - pet.x, owner.y - pet.y); // standing: it looks at him
}

// ---- drawing

// The item for the depth sort of render() in scene.js, or null while there is nothing to draw.
function petItem() {
  if (!pet.ready) return null;
  const f = pjr(pet.x, pet.y, 0), vc = viewXY(pet.x, pet.y), vr = viewRect(pet.x - 14, pet.y - 14, pet.x + 14, pet.y + 14);
  return { x0: vr[0], x1: vr[2], y0: vr[1], y1: vr[3], k: P.s > 0 ? vc[0] + vc[1] : vc[1], sb: [f[0] - 46, f[1] - 64, f[0] + 46, f[1] + 14], draw: drawPet };
}

function drawPet() {
  const fw = pet.face, rt = [-fw[1], fw[0]]; // forward and right in the world; the model is built in (u forward, v right, z up)
  const C = PET_COLORS;
  const parts = [];
  const rect = (u0, u1, v0, v1) => {
    const xa = pet.x + fw[0] * u0 + rt[0] * v0, ya = pet.y + fw[1] * u0 + rt[1] * v0;
    const xb = pet.x + fw[0] * u1 + rt[0] * v1, yb = pet.y + fw[1] * u1 + rt[1] * v1;
    return [Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb)];
  };
  const add = (u0, u1, v0, v1, z0, z1, col) => {
    const r = rect(u0, u1, v0, v1), vr = viewRect(r[0], r[1], r[2], r[3]);
    parts.push({ r, z0, z1, col, k: P.s > 0 ? (vr[0] + vr[2] + vr[1] + vr[3]) / 2 : (vr[1] + vr[3]) / 2 });
  };

  const t = animT, walking = pet.moving;
  const phase = pet.dist * PET_STRIDE;
  const swing = walking ? Math.sin(phase) * 3.5 : 0;
  const bob = walking ? Math.abs(Math.sin(phase)) * 1.6 : Math.sin(t / 600) * 0.5;
  const flap = Math.sin(t / (walking ? 110 : 420)) * (walking ? 5 : 2);
  const sway = Math.sin(t / 380) * 3, flick = Math.sin(t / 90) * 2.5;

  // legs, body and belly
  add(-4 + swing, 6 + swing, -9, -3, 0, 7, C.dark);
  add(-4 - swing, 6 - swing, 3, 9, 0, 7, C.dark);
  add(-9, 9, -9, 9, 7 + bob, 30 + bob, C.body);
  add(9, 10.6, -6, 6, 9 + bob, 27 + bob, C.belly);
  // arms
  add(1, 7, -12.5, -9, 17 + bob, 26 + bob, C.body);
  add(1, 7, 9, 12.5, 17 + bob, 26 + bob, C.body);
  // neck, head, snout, horns, eyes
  add(3, 10, -4.5, 4.5, 29 + bob, 40 + bob, C.body);
  add(5, 16, -5.5, 5.5, 37 + bob, 49 + bob, C.body);
  add(16, 21, -3.5, 3.5, 38 + bob, 44 + bob, C.snout);
  add(1, 8, -5, -3, 49 + bob, 53 + bob, C.dark);
  add(1, 8, 3, 5, 49 + bob, 53 + bob, C.dark);
  add(16, 16.9, -4.5, -1.5, 45 + bob, 48 + bob, C.eye);
  add(16, 16.9, 1.5, 4.5, 45 + bob, 48 + bob, C.eye);
  add(12, 15.5, -6.3, -5.5, 44 + bob, 47 + bob, C.eye);
  add(12, 15.5, 5.5, 6.3, 44 + bob, 47 + bob, C.eye);
  // wings on the back
  for (const s of [-1, 1]) {
    const v0 = s < 0 ? -11.5 : 9.5, v1 = s < 0 ? -9.5 : 11.5;
    add(-12, 4, v0, v1, 25 + bob, 38 + bob, C.wing);
    add(-10, 0, v0, v1, 38 + bob, 46 + bob + flap, C.wingTip);
  }
  // tail with the flame at its end
  add(-20, -9, -4 + sway * 0.3, 4 + sway * 0.3, 8, 17, C.body);
  add(-29, -20, -3.2 + sway * 0.6, 3.2 + sway * 0.6, 9, 16, C.body);
  add(-36, -29, -2.5 + sway, 2.5 + sway, 10, 15, C.dark);
  add(-42, -36, -3.5 + sway, 3.5 + sway, 11, 20 + flick, C.flame);
  add(-41, -37, -2 + sway, 2 + sway, 11, 24 + flick * 1.4, C.core);

  const body = rect(-36, 21, -9, 9);
  groundShadow(body[0], body[1], body[2], body[3], 30);
  parts.sort((m, n) => m.k - n.k || m.z0 - n.z0);
  for (const p of parts) box(p.r[0], p.r[1], p.r[2], p.r[3], p.z0, p.z1, p.col, { noShadow: true });
}
