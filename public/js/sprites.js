'use strict';

// ---------- pixel sprites for the people ----------
// A person is drawn by the vector code in characters.js; here that picture is baked once into a small bitmap (SPRITE_W x SPRITE_H, 0.8 pixel per
// unit), its edges cut to whole pixels (no anti-aliasing: alpha is on or off), and from then on the person is a single drawImage per frame, with
// nearest-neighbour scaling, like the walking sprites of a handheld role-playing game. The bake runs through drawChar itself (o.bake), so every pose,
// direction and animation of the vector code is available without a second set of art. Needs characters.js, shading.js. PIXEL_SPRITES = false: vector.
//
// What a bitmap depends on (the key): the person, pose, facing, the step of a walk (four), the animation and its state, and the time inside a loop of
// SPRITE_LOOP_MS in steps of SPRITE_STEP_MS (the animations are drawn with that quantised time, so they play at about 4 fps and repeat). A walk has
// no time in it, so it has one frame per step. The sprite is baked facing right; a mirrored one is drawn flipped.

const PIXEL_SPRITES = true;
const SPRITE_W = 36, SPRITE_H = 60;           // pixels
const SPRITE_UNIT = 1.25;                      // character units per pixel
const SPRITE_X0 = 22.5, SPRITE_Y0 = 59;        // the origin of the character (hips or feet) inside the bitmap, in units from the left and from the top
const SPRITE_STEP_MS = 250, SPRITE_LOOP_MS = 12000, SPRITE_SHORT_LOOP_MS = 4000;
const SPRITE_MAX = 1600, // about 14 MB of bitmaps; when it is full the oldest 200 go
   SPRITE_BAKES_PER_FRAME = 6;
const spriteCache = new Map();
let spriteBakeStamp = -1, spriteBakes = 0;
let spriteCanvas = null, spriteCtx = null;

// A seated person with no lounge animation only breathes (about 4 s a breath) and types (every 140 ms), so a short loop is enough: 16 bitmaps instead of 48.
// The lounge animations (watch, game, chat, a sip) have cycles of 12 and 14 s and keep the long loop.
function spriteLoopMs(o) {
  return o.pose === 'sit' && !o.laugh && !o.speak && !o.nod && (!o.anim || o.anim === 'type') ? SPRITE_SHORT_LOOP_MS : SPRITE_LOOP_MS;
}
// The step of the loop a person is baked at. A walk has no time in it.
function spriteTq(o, live) {
  return !live || (o.pose === 'walk' && !o.side && !o.laugh && !o.speak) ? 0 : Math.floor((o.t % spriteLoopMs(o)) / SPRITE_STEP_MS);
}

function spriteKey(a, o, live) {
  const ph = o.pose === 'walk' ? (((Math.round(o.ph / (Math.PI / 2)) % 4) + 4) % 4) : 0;
  const tq = spriteTq(o, live);
  return a.id + '|' + o.pose + '|' + o.face + '|' + (o.side ? 1 : 0) + (o.walk4 ? 1 : 0) + (o.laugh ? 1 : 0) + (o.speak ? 1 : 0) + (o.nod ? 1 : 0) + (o.face === 'back' ? 0 : emotionIndex(o.emo)) + (o.bow || 0) +
    '|' + (o.anim || '') + '|' + (o.look || 0) + '|' + (o.status || '') + '|' + ph + '|' + tq;
}

function bakeSprite(role, o, a, tq, ph) {
  if (!spriteCanvas) {
    spriteCanvas = document.createElement('canvas');
    spriteCanvas.width = SPRITE_W; spriteCanvas.height = SPRITE_H;
    spriteCtx = spriteCanvas.getContext('2d', { willReadFrequently: true }); // read back once per sprite, never per frame
  }
  const k = 1 / SPRITE_UNIT, prev = ctx, dummy = { id: a.id };
  ctx = spriteCtx;
  try {
    spriteCtx.setTransform(1, 0, 0, 1, 0, 0);
    spriteCtx.clearRect(0, 0, SPRITE_W, SPRITE_H);
    const bo = Object.assign({}, o, { bake: true, flip: false, k, t: tq * SPRITE_STEP_MS, ph: ph * (Math.PI / 2) });
    drawChar(role, SPRITE_X0 * k, SPRITE_Y0 * k, bo, dummy);
  } finally { ctx = prev; }
  const img = spriteCtx.getImageData(0, 0, SPRITE_W, SPRITE_H), d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 96 ? 255 : 0; // whole pixels: no anti-aliased edge
  const c = document.createElement('canvas');
  c.width = SPRITE_W; c.height = SPRITE_H;
  c.getContext('2d').putImageData(img, 0, 0);
  return { c, top: (dummy.hy - SPRITE_Y0 * k) / k };
}

// Draw a person as a sprite. Returns false when it cannot (the caller draws the vector person instead).
function drawCharSprite(role, X, Y, o, a) {
  const live = !reduced, key = spriteKey(a, o, live);
  let e = spriteCache.get(key);
  if (!e) {
    if (o.t !== spriteBakeStamp) { spriteBakeStamp = o.t; spriteBakes = 0; }
    if (spriteBakes >= SPRITE_BAKES_PER_FRAME) return false; // a lot of new ones in one frame (the first): the vector picture stands in
    spriteBakes++;
    if (spriteCache.size >= SPRITE_MAX) { let n = 200; for (const old of spriteCache.keys()) { spriteCache.delete(old); if (--n <= 0) break; } }
    const walkStep = o.pose === 'walk' ? ((Math.round(o.ph / (Math.PI / 2)) % 4) + 4) % 4 : 0;
    const tq = spriteTq(o, live);
    e = bakeSprite(role, o, a, tq, walkStep);
    spriteCache.set(key, e);
  }
  const k = o.k;
  ctx.save();
  ctx.translate(X, Y);
  ctx.scale(o.flip ? -k : k, k);
  if (o.pose !== 'sit') groundBlob(0, 1, 11.5, 4.3); // the contact shadow stays vector (a soft shape would be cut to pixels)
  ctx.imageSmoothingEnabled = SPRITE_UNIT * k * sc * dpr < 1; // shrunk below one device pixel per sprite pixel: smooth, or the pixels shimmer
  ctx.drawImage(e.c, -SPRITE_X0, -SPRITE_Y0, SPRITE_W * SPRITE_UNIT, SPRITE_H * SPRITE_UNIT);
  ctx.restore();
  a.hx = X;
  a.hy = Y + e.top * k;
  a.fy = Y;
  const hw = Math.max(9, 11 * k * sc); // the box of a click on the character: about the body, a few pixels of margin only
  a.hitR = { x: X * sc - hw, y: a.hy * sc - 1, w: hw * 2, h: Math.max(16, (Y - a.hy) * sc + 2) };
  return true;
}

// ---------- the dragon ----------
// The same idea for the dragon: baked through drawPet(bk) into a bitmap per facing, per pose and per step of its loop, then drawn flipped for west. A rider
// makes two bitmaps (the dragon behind him and the dragon in front of him) with him drawn between, as a sprite of his own, so he stays in step with the lift.
const PSPR_X0 = 90, PSPR_Y0 = 190, PSPR_W = 144, PSPR_H = 172; // the model units around the dragon's feet that the bitmap covers (x -90..90, y -190..+24)
const petSpriteCache = new Map();
const PET_BAKES_PER_FRAME = 4; // its own budget, not shared with the people: a landing needs a new back and front bitmap nearly every frame
let petBakeStamp = -1, petBakes = 0;
let petBakeCanvas = null, petBakeCtx = null;

function bakePetSprite(bk) {
  if (!petBakeCanvas) {
    petBakeCanvas = document.createElement('canvas');
    petBakeCanvas.width = PSPR_W; petBakeCanvas.height = PSPR_H;
    petBakeCtx = petBakeCanvas.getContext('2d', { willReadFrequently: true });
  }
  const prev = ctx, f = pj(pet.x, pet.y, 0);
  ctx = petBakeCtx; inking = true;
  try {
    petBakeCtx.setTransform(1, 0, 0, 1, 0, 0);
    petBakeCtx.clearRect(0, 0, PSPR_W, PSPR_H);
    petBakeCtx.setTransform(1 / SPRITE_UNIT, 0, 0, 1 / SPRITE_UNIT, 0, 0);
    petBakeCtx.translate(PSPR_X0 - f[0], PSPR_Y0 - f[1]);
    drawPet(bk);
  } finally { ctx = prev; inking = false; shading = false; }
  const img = petBakeCtx.getImageData(0, 0, PSPR_W, PSPR_H), d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 96 ? 255 : 0;
  const c = document.createElement('canvas');
  c.width = PSPR_W; c.height = PSPR_H;
  c.getContext('2d').putImageData(img, 0, 0);
  return c;
}

// Draw the dragon (and the rider) as sprites. Returns false when it cannot (drawPet then draws the vector dragon).
function drawPetSprite() {
  const fw = pet.face;
  if (!fw) return false;
  const fx = Math.round(fw[0]), fy = Math.round(fw[1]);
  let bf, mirror = false;
  if (fy === 0 && fx !== 0) { bf = [1, 0]; mirror = fx < 0; } else if (fy > 0) bf = [0, 1]; else if (fy < 0) bf = [0, -1]; else return false;
  const riding = !!pet.ride, tuckC = riding ? petRideEase(pet.ride.lift) : 0, lv = Math.round(tuckC * 4);
  const flying = lv > 0; // the last step of a landing (and the first of a lift-off) is the standing pose: no change of picture when the ride ends
  const walking = pet.moving && !riding, joyOn = pet.joy > performance.now() && !riding, restOn = !!pet.rest && !riding;
  const rideA = pet.ride && mainAgent(), rideP = rideA && layout && layout.byId.get(MAIN_ID), rider = !!(rideA && rideP);
  let tq, ph = 0;
  if (walking) { ph = ((Math.round(pet.dist * PET_STRIDE / (Math.PI / 4)) % 8) + 8) % 8; tq = ph; }
  else tq = Math.floor((animT % (flying ? 1000 : 4000)) / SPRITE_STEP_MS);
  const petEmo = emotionIndex(petEmotion({ rest: restOn, joyOn }));
  const base = bf[0] + ',' + bf[1] + '|' + (flying ? 'f' + lv : 'g') + '|' + (walking ? 'w' : 's') + tq + '|' + petEmo + '|';
  const layers = rider ? ['back', 'front'] : [null], bitmaps = [];
  for (const layer of layers) {
    const key = base + (layer || 'all');
    let c = petSpriteCache.get(key);
    if (!c) {
      if (animT !== petBakeStamp) { petBakeStamp = animT; petBakes = 0; }
      if (petBakes >= PET_BAKES_PER_FRAME) return false;
      petBakes++;
      if (petSpriteCache.size >= 100) { let n = 20; for (const old of petSpriteCache.keys()) { petSpriteCache.delete(old); if (--n <= 0) break; } }
      c = bakePetSprite({ face: bf, flying, tuck: lv / 4, walking, phase: ph * (Math.PI / 4), t: walking ? ph * 125 : tq * SPRITE_STEP_MS, joy: joyOn, rest: restOn, emo: petEmotion({ rest: restOn, joyOn }), layer });
      petSpriteCache.set(key, c);
    }
    bitmaps.push(c);
  }
  const f = pj(pet.x, pet.y, 0), lift = tuckC * PET_FLY_Z, lp = pj(pet.x, pet.y, lift * PET_SCALE)[1] - f[1];
  petShadow(tuckC);
  const put = (c) => {
    ctx.save();
    ctx.translate(f[0], f[1] + lp);
    if (mirror) ctx.scale(-1, 1);
    ctx.imageSmoothingEnabled = SPRITE_UNIT * sc * dpr < 1;
    ctx.drawImage(c, -PSPR_X0, -PSPR_Y0, PSPR_W * SPRITE_UNIT, PSPR_H * SPRITE_UNIT);
    ctx.restore();
  };
  put(bitmaps[0]);
  if (rider) {
    const bob = Math.sin((tq * SPRITE_STEP_MS) / 260) * 1.2 * (lv / 4); // the dragon's bob in the same quantised time
    drawAgent(rideA, rideP, { z: ((26.5 + bob) * petRideEase(pet.ride.t) + lift) * PET_SCALE, face: pet.face });
    put(bitmaps[1]);
  }
  return true;
}
