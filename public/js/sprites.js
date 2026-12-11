'use strict';

// ---------- pixel sprites for the dragon ----------
// The dragon is drawn by the vector code in pet.js; here that picture is baked into a bitmap (SPRITE_UNIT world units per pixel) per facing, per pose and
// per step of its loop (SPRITE_STEP_MS), its edges cut to whole pixels (alpha on or off), then drawn flipped for west. A rider makes two bitmaps (the dragon
// behind him and the dragon in front of him) with him drawn between, by the vector code of the people (chibi.js), so he stays in step with the lift.
// The people themselves are no sprites any more: they are drawn as the vector shapes of the design. PIXEL_SPRITES = false: the vector dragon.

const PIXEL_SPRITES = true;
const SPRITE_UNIT = 1.25;                      // world units per pixel
const SPRITE_STEP_MS = 250;
const PSPR_X0 = 56, PSPR_Y0 = 80, PSPR_W = 76, PSPR_H = 96; // the world units around the dragon's feet that the bitmap covers (x -56..+39, y -80..+40: the tail of a dragon seen from behind hangs down), for PET_SCALE 0.7 (pet.js; also right for anything up to 0.8)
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
