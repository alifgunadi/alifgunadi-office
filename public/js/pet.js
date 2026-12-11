'use strict';

// ---------- the pet: a small dragon (an original design: obsidian scales, bone horns and spikes, glowing eyes) that always follows AlifGunadi ----------
// It is made of rounded parts (tapering tubes, balls, a curved wing membrane) projected with pj() from a model in 3D points, shaded like the
// people (shading.js) and sorted by depth among themselves, so it turns with the camera and takes its place in the depth sort like any
// other item. It lives only in this page (nothing is sent to the server). Where it stands and which way it faces:
// pet-follow.js. It walks on the same navigation grid as AlifGunadi, so it goes round desks and through doors.

const PET_SPEED = 165;       // world units per second (a little faster than AlifGunadi, so it can catch up)
const PET_TRIES = 5;         // candidate places tried per plan
const PET_STRIDE = 0.11;
const PET_SPOT_DX = 70;       // its place in front of the desk is this far (times the desk scale) to the side of the middle, beside the name plate...
const PET_SPOT_NOSE = 23;    // ...and this much farther, because it faces the desk and its nose (PET_NOSE x PET_SCALE long) must not cover the plate
const PET_SCALE = 0.7;       // the size of the model below in the world: about the 44 x 30 of the design's dragon, small enough that its whole body (petFits) fits beside the name plate of a desk in the CEO office

const pet = { ready: false, key: '', x: 0, y: 0, face: [0, 1], path: null, d: 0, moving: false, dist: 0, nextPlan: 0, goal: null,
  joy: 0, ride: null, lx: NaN, ly: NaN, away: false }; // ride: { t (hop onto it), fx, fy, secs, lift (0..1 in the air), land } while AlifGunadi sits on it; lx, ly: where he was last frame; away: it is walking off after he got down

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
  const spot = petCandidates(g, { x: owner.x, y: owner.y + 1 }, owner, PET_SCALE)[0] || navNearestFree(g, owner.x, owner.y, 12);
  pet.x = spot ? spot[0] : owner.x;
  pet.y = spot ? spot[1] : owner.y;
  pet.path = null; pet.d = 0; pet.moving = false;
  pet.goal = { x: pet.x, y: pet.y, for: { x: owner.x, y: owner.y }, spot: petIsSpot(owner, pet.x, pet.y) };
}

function petPlan(g, owner, now) {
  const cands = petCandidates(g, pet, owner, PET_SCALE);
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
  if (!a || !layout || !layout.byId.get(MAIN_ID) || !isFinite(a.x) || !isFinite(a.y)) { pet.ready = false; pet.ride = null; return; }
  const g = layoutNav(layout), key = layoutKey(layout), owner = petOwner(a);
  if (!pet.ready || pet.key !== key) {
    pet.ready = true; pet.key = key; pet.face = [0, 1]; pet.ride = null; pet.away = false; pet.lx = a.x; pet.ly = a.y;
    petPlaceNear(g, owner);
    return;
  }
  // Resting (pet-care.js): it stays where it lies, never boards, never follows, until the chip is pressed again.
  if (pet.rest) { pet.rest = { x: pet.x, y: pet.y }; pet.ride = null; pet.path = null; pet.moving = false; pet.away = false; pet.lx = a.x; pet.ly = a.y; return; }
  // The moment he moves to another place he gets on its back and it flies with him; when he stops it lands and steps off.
  const mdx = a.x - pet.lx, mdy = a.y - pet.ly;
  pet.lx = a.x; pet.ly = a.y;
  const going = !reduced && !big && petOwnerMoving(a);
  if (pet.ride && (reduced || big)) petDismount(g, owner, now, true); // nothing to animate: it is simply beside him
  else if (going && !pet.ride) pet.ride = { t: 0, fx: pet.x, fy: pet.y, secs: petRideSecs(Math.hypot(pet.x - a.x, pet.y - a.y)), lift: 0, land: false };
  if (pet.ride && petRide(dt, g, owner, now, a, mdx, mdy, going)) return;
  const far = petNeedsWalk(pet, owner) && !petSettled(pet, pet.goal, owner);
  if (reduced || big) { // no walking: it is simply there
    if (far) petPlaceNear(g, owner);
    pet.moving = false;
  } else {
    if (far && now >= pet.nextPlan && (!pet.path || !petSettledFor(owner))) petPlan(g, owner, now);
    if (pet.path && !pet.away && petArrived(pet, owner)) { pet.path = null; pet.moving = false; }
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
  if (!pet.path) pet.away = false;
  if (!pet.moving) {
    // standing: it looks at him, except at a spot in front of his desk, where it looks along the desk towards the middle of it
    const atSpot = pet.goal && pet.goal.spot && petSettled(pet, pet.goal, owner);
    pet.face = petRoomyFace(g, atSpot ? [owner.x >= pet.x ? 1 : -1, 0] : petAxis(pet.face, owner.x - pet.x, owner.y - pet.y));
  }
}

// The facing closest to `want` in which its whole body is on free floor (want, the way it faces now, then the other axes), so a tail or a head
// does not stand in a wall; want when none of them fits.
function petRoomyFace(g, want) {
  for (const f of [want, pet.face, [want[1], want[0]], [-want[1], -want[0]], [-want[0], -want[1]]]) if (petFits(g, pet.x, pet.y, f, PET_SCALE)) return f;
  return want;
}

// While he rides: the dragon flies to him, lifts off with him and goes where he goes (the way he walks, so round the furniture), facing the way he heads.
// When he stops it comes down (lift 1 -> 0) with him on its back and then he gets off. Returns true while the ride goes on.
function petRide(dt, g, owner, now, a, dx, dy, going) {
  const r = pet.ride;
  r.land = !going;
  r.lift = Math.min(1, Math.max(0, r.lift + (going ? 1 : -1) * PET_FLY_RATE * dt));
  if (r.land && r.lift <= 0) { petDismount(g, owner, now, false); return false; }
  const e = petRideEase(r.t = Math.min(1, r.t + dt / r.secs));
  pet.x = r.fx + (a.x - r.fx) * e; pet.y = r.fy + (a.y - r.fy) * e;
  pet.path = null; pet.goal = null; pet.moving = going; pet.away = false;
  const step = Math.hypot(dx, dy);
  if (going && step > 0.001) { pet.face = petAxis(pet.face, dx, dy); pet.dist += step; }
  return true;
}

// He got down (or the ride cannot go on): it steps off to a place beside him. With no walking to do (`still`: reduced motion) it is put there at once, since it cannot stay on the spot he stands on.
function petDismount(g, owner, now, still) {
  pet.ride = null; pet.moving = false;
  pet.away = !still && petPlan(g, owner, now);
  if (!pet.away) petPlaceNear(g, owner);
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
  const ca = [-PET_TAIL * S, -PET_HALF * S], cb = [PET_NOSE * S, PET_HALF * S];
  const xa = pet.x + fw[0] * ca[0] + rt[0] * ca[1], ya = pet.y + fw[1] * ca[0] + rt[1] * ca[1];
  const xb = pet.x + fw[0] * cb[0] + rt[0] * cb[1], yb = pet.y + fw[1] * cb[0] + rt[1] * cb[1];
  const f = pjr(pet.x, pet.y, 0), vr = viewRect(Math.min(xa, xb), Math.min(ya, yb), Math.max(xa, xb), Math.max(ya, yb));
  return { x0: vr[0], x1: vr[2], y0: vr[1], y1: vr[3], k: P.s > 0 ? vr[2] + vr[3] : vr[3], sb: [f[0] - 60, f[1] - 84, f[0] + 60, f[1] + 44], draw: drawPet };
}

// A capsule (the hull of two circles a and b, each [x, y, radius] in screen px) as the current path. Tapering tubes are chains of these.
function petHull(a, b) {
  const dx = b[0] - a[0], dy = b[1] - a[1], L = Math.hypot(dx, dy);
  ctx.beginPath();
  if (L <= Math.abs(a[2] - b[2]) + 0.01) { const big = a[2] >= b[2] ? a : b; ctx.arc(big[0], big[1], big[2], 0, TAU); return; } // one circle swallows the other
  const th = Math.atan2(dy, dx), ph = Math.acos((a[2] - b[2]) / L);
  ctx.arc(a[0], a[1], a[2], th + ph, th + TAU - ph);
  ctx.arc(b[0], b[1], b[2], th - ph, th + ph);
  ctx.closePath();
}

// bk (optional, sprites.js): the pose to bake into a bitmap { face, flying, tuck, walking, phase, t, joy, rest, emo, layer } instead of the live one; layer 'back' / 'front' is the
// part of the dragon behind / in front of the rider.
// The soft (or, in the chibi look, flat) shadow on the floor under the dragon.
function petShadow(tuck) {
  const fw = pet.face, rt = [-fw[1], fw[0]], S = PET_SCALE;
  const world = (u, v) => [pet.x + (fw[0] * u + rt[0] * v) * S, pet.y + (fw[1] * u + rt[1] * v) * S];
  if (SMOOTH_SHADING && !(typeof CHIBI_LOOK !== 'undefined' && CHIBI_LOOK)) floorBlob(pet.x, pet.y, fw, rt, 36 * S * (1 - 0.2 * tuck), 15 * S * (1 - 0.2 * tuck));
  else { // the chibi look: a flat ellipse under the body, black at 20 % like the shadow of the people
    const sh = 1 - 0.2 * tuck, pts = [];
    for (let i = 0; i < 20; i++) { const t = (i / 20) * TAU, w = world(-10 + Math.cos(t) * 36 * sh, Math.sin(t) * 13 * sh); pts.push(pj(w[0], w[1], 0)); }
    fillPoly(pts, 'rgba(0,0,0,0.2)');
  }
}

function drawPet(bk) {
  if (!bk && typeof drawPetSprite === 'function' && PIXEL_SPRITES && CHIBI_LOOK && drawPetSprite()) return; // a baked pixel sprite
  const fw = bk ? bk.face : pet.face, rt = [-fw[1], fw[0]]; // forward and right in the world; the model is built in (u forward, v right, z up)
  const C = PET_COLORS, S = PET_SCALE, K = P.K;
  const world = (u, v) => [pet.x + (fw[0] * u + rt[0] * v) * S, pet.y + (fw[1] * u + rt[1] * v) * S];
  const flying = bk ? bk.flying : !!pet.ride, tuck = bk ? bk.tuck : (flying ? petRideEase(pet.ride.lift) : 0), lift = bk ? 0 : tuck * PET_FLY_Z; // in the air: legs tucked, wings beating, a little above the floor
  const pt = (u, v, z) => { const w = world(u, v); return pj(w[0], w[1], (z + lift) * S); };
  // How near to the camera a point is: the viewing direction in view coordinates is (s/c, 1, tilt/(c*zk)) (the one that keeps a screen position).
  const camA = P.s / P.c, camZ = P.tilt / (P.c * P.zk);
  const depth = (u, v, z) => { const w = world(u, v), q = viewXY(w[0], w[1]); return camA * q[0] + q[1] + camZ * (z + lift) * S; };

  const t = bk ? bk.t : animT, walking = bk ? bk.walking : pet.moving && !flying;
  const phase = bk ? bk.phase : pet.dist * PET_STRIDE;
  const swing = walking ? Math.sin(phase) * 3.2 : 0;
  const asleep = bk ? !!bk.rest : !!pet.rest && !flying; // lying still: slow breathing, no wing flaps, no jaw twitch
  const joy = (bk ? bk.joy : pet.joy > performance.now() && !flying) ? Math.abs(Math.sin(t / 110)) : 0; // petted or fed: it hops (pet-care.js)
  const bob = asleep ? Math.sin(t / 1100) * 0.6 - 1.5 : joy * 3 + (flying ? Math.sin(t / 260) * 1.2 * tuck : walking ? Math.abs(Math.sin(phase)) * 1.4 : Math.sin(t / 700) * 0.5);
  // flying: one wing beat per 1000 ms, so the four baked steps (SPRITE_STEP_MS, sprites.js) land on fixed poses (middle, up, middle, down) instead of aliasing a fast beat
  const flap = asleep ? Math.sin(t / 1400) * 0.6 : flying ? Math.sin(t * TAU / 1000) * (1.8 + 5.2 * tuck) : Math.sin(t / (walking ? 120 : 520)) * (walking ? 4.5 : 1.8);
  const emo = bk ? bk.emo : petEmotion({ rest: !!pet.rest && !flying, joyOn: pet.joy > performance.now() && !flying }); // its face: asleep, happy or plain (emotion-logic.js)
  const sway = Math.sin(t / (joy ? 140 : 420)) * 3 * (1 + joy), snarl = !asleep && Math.sin(t / 900) > 0.92 ? 1.4 : 0; // now and then the jaw drops a little

  // ---- round primitives (screen space, shaded like the people: soft gradients, or bands and an ink line in toon style)
  const inkOn = () => inking || (shading && TOON_SHADING);
  const ball = (u, v, z, r, col) => {
    const p = pt(u, v, z), R = r * S * K;
    ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, TAU);
    fillBlob(col, p[0], p[1], R, R);
  };
  // a tapering tube through nodes [u, v, z, radius]: one capsule per pair; in toon style all the ink goes down first so no seam shows at the joints
  const tube = (nodes, col) => {
    const sp = nodes.map((n) => { const p = pt(n[0], n[1], n[2]); return [p[0], p[1], Math.max(0.3, n[3] * S * K)]; });
    if (inkOn()) {
      ctx.lineWidth = inking ? CHAR_INK_W * 2 : TOON_LINE * 2; ctx.lineJoin = 'round'; ctx.strokeStyle = inking ? CHAR_INK : TOON_INK;
      for (let i = 0; i + 1 < sp.length; i++) { petHull(sp[i], sp[i + 1]); ctx.stroke(); }
    }
    for (let i = 0; i + 1 < sp.length; i++) {
      petHull(sp[i], sp[i + 1]);
      ctx.fillStyle = shadeLimb(col, sp[i][0], sp[i][1], sp[i + 1][0], sp[i + 1][1], sp[i][2] + sp[i + 1][2]);
      ctx.fill();
    }
  };
  const fillShape = (col, pts) => {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p[0]); y0 = Math.min(y0, p[1]); x1 = Math.max(x1, p[0]); y1 = Math.max(y1, p[1]); }
    fillLin(col, x0, y0, x1, y1);
  };
  const spike = (u, v, z, h, w, col) => { // a small horn standing on the back
    const a = pt(u - w, v, z), b = pt(u + w, v, z), c = pt(u - w * 0.3, v, z + h);
    ctx.beginPath(); ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]); ctx.lineTo(c[0], c[1]); ctx.closePath();
    fillShape(col, [a, b, c]);
  };
  const mid = (a, b, toward, f) => { const m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; return [m[0] + (toward[0] - m[0]) * f, m[1] + (toward[1] - m[1]) * f]; };

  const parts = [];
  const part = (k, draw) => parts.push({ k, draw });

  // four legs (diagonal pairs swing together): thigh, knee, paw and a bone toe
  for (const [u0, sx] of [[5, 1], [-11, -1]]) {
    for (const s of [-1, 1]) {
      const sw = s * sx * swing, front = sx > 0;
      part(depth(u0, s * 12, 19.5), () => {
        const pu = u0 + (front ? 3 : 1) + sw - (front ? 0 : 3) * tuck, pv = s * 6.6, up = tuck * 8; // in the air the paws are drawn up under the belly
        tube([[u0 + 1, s * 6.3, 16 + bob, front ? 3.7 : 4.4], [u0 + (front ? 2 : -1.5) + sw * 0.5, s * 6.8, 9 + up * 0.5, front ? 2.5 : 2.9], [pu, pv, 2.4 + up, 2.5]], C.body);
        tube([[pu, pv, 1.7 + up, 2.1], [pu + 4.4, pv, 0.9 + up, 0.55]], C.bone);
      });
    }
  }

  // body: belly peeking out underneath, then the barrel, a dark ridge along the back with bone spikes, tall at the shoulders and shrinking towards the tail
  part(depth(0, 0, 19.5), () => {
    tube([[-9, 0, 15.2 + bob, 6.2], [8, 0, 16 + bob, 7]], C.belly);
    tube([[-9, 0, 18.8 + bob, 7], [1, 0, 19.6 + bob, 7.8], [9, 0, 20.5 + bob, 8.2]], C.body);
    tube([[-10, 0, 25.6 + bob, 2.3], [10, 0, 27 + bob, 3]], C.scale);
    [[10, 5], [4, 6.5], [-2, 6], [-8, 5], [-13, 3.6]].forEach(([u, h]) => spike(u, 0, 27.4 + bob - (u < -6 ? 1.2 : 0), h, 1.8, C.bone));
  });

  // neck rising in a curve
  part(depth(13, 0, 30), () => {
    tube([[8, 0, 22.5 + bob, 6], [12.5, 0, 30 + bob, 5], [18, 0, 37 + bob, 4.6]], C.body);
    [[7.6, 29, 4.2], [11.2, 34.6, 3.6]].forEach(([u, z, h]) => spike(u, 0, z + bob, h, 1.4, C.bone));
  });

  // head: skull, snout, lower jaw, fangs, glow in the mouth, brow, eyes
  part(depth(23, 0, 40.5), () => ball(23, 0, 40.5 + bob, 5.3, C.body));
  part(depth(28, 0, 39.4), () => tube([[25.5, 0, 39.6 + bob, 3.7], [30.5, 0, 39.2 + bob, 2.7]], C.dark));
  part(depth(27, 0, 36.3), () => tube([[23.5, 0, 36.2 - snarl + bob, 3], [29.6, 0, 36.4 - snarl + bob, 2]], C.dark));
  part(depth(29.2, 0, 37.6), () => ball(29.2, 0, 37.6 - snarl * 0.5 + bob, 1.2, C.ember));
  for (const s of [-1, 1]) {
    part(depth(30.2, s * 2, 36.4), () => tube([[30.2, s * 2, 37.6 - snarl + bob, 0.9], [30.2, s * 2, 35.2 - snarl + bob, 0.15]], C.bone)); // fang
    part(depth(26.4, s * 3.2, 41.6), () => {
      if (emo === Emotion.SLEEPY) tube([[26.2, s * 1.8, 41.3 + bob, 0.5], [26.2, s * 4.6, 41.3 + bob, 0.5]], C.dark); // closed lid
      else if (emo === Emotion.HAPPY) tube([[26.2, s * 1.9, 40.9 + bob, 0.55], [26.6, s * 3.2, 42.4 + bob, 0.55], [26.2, s * 4.5, 40.9 + bob, 0.55]], C.eye); // a happy arc
      else { ball(26.4, s * 3.2, 41.6 + bob, 1.3, C.eye); ball(26.9, s * 3.2, 41.7 + bob, 0.6, C.eyeCore); }
    });
    const bz = emo === Emotion.HAPPY ? 1.2 : 0; // a raised brow when it is happy
    part(depth(26.2, s * 2.8, 43.2), () => tube([[25, s * 1.2, 43.5 + bz + bob, 1], [27.4, s * 4.4, 42.6 + bz + bob, 0.8]], C.scale)); // heavy, level brow: it frowns
    // swept-back horn
    part(depth(12, s * 4, 49), () => tube([[20.5, s * 3.4, 45 + bob, 1.8], [14.5, s * 4.3, 48.6 + bob, 1.4], [8.5, s * 4, 51.3 + bob, 0.9], [3.5, s * 3.2, 52 + bob, 0.25]], C.bone));
  }

  // wings: a curved membrane between bone fingers, scalloped at the back, held up and open
  for (const s of [-1, 1]) {
    part(depth(-6, s * 12, 34), () => {
      const q = (u, v, z) => pt(u, s * v, z + bob);
      const sh = q(4, 5.5, 28), wr = q(-1, 15, 45 + flap * 0.5), ta = q(-3, 24, 50 + flap), tb = q(-13, 21, 43 + flap), tc = q(-20, 14, 35 + flap * 0.5), rb = q(-9, 5, 25);
      const c1 = mid(ta, tb, wr, 0.3), c2 = mid(tb, tc, wr, 0.3), c3 = mid(tc, rb, wr, 0.2);
      ctx.beginPath();
      ctx.moveTo(sh[0], sh[1]); ctx.lineTo(wr[0], wr[1]); ctx.lineTo(ta[0], ta[1]);
      ctx.quadraticCurveTo(c1[0], c1[1], tb[0], tb[1]);
      ctx.quadraticCurveTo(c2[0], c2[1], tc[0], tc[1]);
      ctx.quadraticCurveTo(c3[0], c3[1], rb[0], rb[1]);
      ctx.closePath();
      fillShape(C.wing, [sh, wr, ta, tb, tc, rb]);
      ctx.save(); ctx.beginPath(); // the lit rim along the scalloped edge
      ctx.moveTo(ta[0], ta[1]);
      ctx.quadraticCurveTo(c1[0], c1[1], tb[0], tb[1]);
      ctx.quadraticCurveTo(c2[0], c2[1], tc[0], tc[1]);
      ctx.quadraticCurveTo(c3[0], c3[1], rb[0], rb[1]);
      ctx.lineWidth = 1.3 * S; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = C.wingEdge; ctx.stroke(); ctx.restore();
      const w = (u, v, z, r) => [u, s * v, z + bob, r];
      tube([w(4, 5.5, 28, 1.9), w(-1, 15, 45 + flap * 0.5, 1.2)], C.dark);                       // the arm bone
      tube([w(-1, 15, 45 + flap * 0.5, 1.1), w(-3, 24, 50 + flap, 0.55)], C.dark);              // fingers
      tube([w(-1, 15, 45 + flap * 0.5, 0.9), w(-13, 21, 43 + flap, 0.5)], C.dark);
      tube([w(-1, 15, 45 + flap * 0.5, 0.8), w(-20, 14, 35 + flap * 0.5, 0.45)], C.dark);
      tube([w(-3, 24, 50 + flap, 0.9), w(-7, 26.5, 52.8 + flap, 0.15)], C.bone);                 // the barb on the wing tip
    });
  }

  // tail: long, tapering, swaying, with bone spikes on top and a leaf-shaped blade at the end
  part(depth(-28, 0, 17), () => {
    tube([[-11, 0, 17.5 + bob * 0.5, 5.2], [-20, sway * 0.2, 17.2, 4.4], [-29, sway * 0.5, 16.3, 3.4], [-38, sway * 0.8, 15.4, 2.5], [-46, sway, 15, 1.7]], C.body);
    [[-18, 0.15, 21.4, 4.6], [-26, 0.4, 19.6, 3.8], [-34, 0.65, 17.8, 3]].forEach(([u, f, z, h]) => spike(u, sway * f, z, h, 1.5, C.bone));
    const b = pt(-44, sway * 0.95, 15.2), tip = pt(-53, sway * 1.15, 15.2), l = pt(-48.5, sway * 1.05 + 4.4, 15.2), r = pt(-48.5, sway * 1.05 - 4.4, 15.2);
    ctx.beginPath(); ctx.moveTo(b[0], b[1]);
    ctx.quadraticCurveTo(l[0], l[1], tip[0], tip[1]);
    ctx.quadraticCurveTo(r[0], r[1], b[0], b[1]);
    ctx.closePath();
    fillShape(C.bone, [b, tip, l, r]);
  });

  // AlifGunadi on its back: drawn here, not as an agent of his own, so wings, neck and head sort around him. He comes after the wings and the body.
  const rideA = pet.ride && mainAgent(), rideP = rideA && layout && layout.byId.get(MAIN_ID);
  const riderKey = Math.max(depth(0, 0, 36), depth(-6, 12, 34), depth(-6, -12, 34)) + 0.01;
  if (!bk && rideA && rideP) {
    const ez = petRideEase(pet.ride.t);
    part(riderKey, () => drawAgent(rideA, rideP, { z: ((26.5 + bob) * ez + lift) * S, face: fw }));
  }

  if (!bk) petShadow(tuck);
  parts.sort((m, n) => m.k - n.k);
  const list = bk && bk.layer ? parts.filter((p) => (bk.layer === 'back' ? p.k <= riderKey : p.k > riderKey)) : parts;
  // drawAgent switches shading off when it ends, so it is set again for every part
  try { for (const p of list) { shading = bk ? false : SMOOTH_SHADING; shadeFlip = false; p.draw(); } } finally { shading = false; } // the flat helpers are for everything else on the page
}
