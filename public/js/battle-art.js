'use strict';

// ---------- duel pet art: the twelve pets drawn for the duel screen (no global state, nothing from the office dragon) ----------
// Each pet is drawn in an 80 x 80 box with its feet at (40, 74), from the front (the opponent) or from behind (only the player's pet), with the eyes of a
// pose: idle | attack | hit | ko. battleArtSprite() bakes one pose into a bitmap, its edges cut to whole pixels, and caches it; the scene scales it up without
// smoothing. Nothing here reads the office, so two pets can be drawn at once and the office dragon is never touched. Needs nothing else.

const BATTLE_ART_SIZE = 80;
const BATTLE_ART_FEET = [40, 74];
const BATTLE_ART_INK = '#2b1b17';
const BATTLE_ART_EL = Object.freeze({ water: '#3d8bd9', fire: '#e8602c', metal: '#9fabb8', nature: '#5fa85a', wind: '#8ad4ea', earth: '#a8763c' });
const BATTLE_ART_POSES = Object.freeze(['idle', 'attack', 'hit', 'ko']);
const battleArtCache = new Map();
const BATTLE_ART_CACHE_MAX = 60;

function baShape(c, fill, build) {
  c.beginPath(); build(c);
  c.fillStyle = fill; c.fill();
  c.lineWidth = 1.6; c.lineJoin = 'round'; c.strokeStyle = BATTLE_ART_INK; c.stroke();
}
const baE = (c, x, y, rx, ry, fill) => baShape(c, fill, (k) => k.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2));
const baP = (c, pts, fill) => baShape(c, fill, (k) => { k.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) k.lineTo(pts[i][0], pts[i][1]); k.closePath(); });
const baR = (c, x, y, w, h, fill, r) => baShape(c, fill, (k) => { k.roundRect(x, y, w, h, r === undefined ? 2 : r); });
function baLine(c, pts, col, w) {
  c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
  c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}

// A pair of eyes centred on x with `gap` between them, in the look of the pose.
function baEyes(c, x, y, gap, r, pose, col) {
  for (const s of [-1, 1]) {
    const ex = x + s * gap / 2;
    if (pose === 'ko') { baLine(c, [[ex - r, y], [ex + r, y]], BATTLE_ART_INK, 1.6); continue; }
    if (pose === 'hit') { baLine(c, [[ex - r, y - r], [ex + r, y + r]], BATTLE_ART_INK, 1.6); baLine(c, [[ex - r, y + r], [ex + r, y - r]], BATTLE_ART_INK, 1.6); continue; }
    baE(c, ex, y, r, r * 1.1, col || '#fff');
    baE(c, ex + s * (pose === 'attack' ? -0.3 : 0), y + 0.4, r * 0.5, r * 0.6, BATTLE_ART_INK);
    if (pose === 'attack') baLine(c, [[ex - s * r * 1.3, y - r * 1.9], [ex + s * r * 0.9, y - r * 1.1]], BATTLE_ART_INK, 1.8); // angry brow
  }
}

const BATTLE_ART_DRAW = {
  // dragon seen from behind: wings wide, spined back, the head peeking over the shoulders, the tail toward the viewer
  obsidrakeBack(c, p) {
    const E = BATTLE_ART_EL;
    baP(c, [[20, 40], [3, 24], [8, 46], [4, 54], [18, 52], [26, 58]], '#7a1f31');
    baP(c, [[60, 40], [77, 24], [72, 46], [76, 54], [62, 52], [54, 58]], '#7a1f31');
    baLine(c, [[22, 42], [8, 28]], '#eadfc6', 1.6); baLine(c, [[58, 42], [72, 28]], '#eadfc6', 1.6);
    baP(c, [[34, 66], [46, 66], [43, 76], [37, 76]], '#3b3e52');                 // tail toward the viewer
    baE(c, 40, 54, 19, 18, '#3b3e52');                                           // back
    baE(c, 40, 54, 8, 15, '#5d2434');                                            // ridge
    for (let i = 0; i < 4; i++) baP(c, [[37, 42 + i * 8], [43, 42 + i * 8], [40, 36 + i * 8]], '#eadfc6');
    baE(c, 40, 30, 9, 8, '#3b3e52');                                             // head
    baP(c, [[33, 26], [29, 15], [37, 22]], '#eadfc6'); baP(c, [[47, 26], [51, 15], [43, 22]], '#eadfc6');
    baE(c, 31, 71, 7, 4, '#22242f'); baE(c, 49, 71, 7, 4, '#22242f');            // hind feet
    if (p === 'attack') baE(c, 40, 37, 5, 2.4, E.fire);                          // ember at the throat
  },
  vanekite(c, p) {
    const E = BATTLE_ART_EL;
    baP(c, [[34, 62], [30, 78], [40, 70], [50, 78], [46, 62]], '#4b78c8');       // forked tail
    baP(c, [[28, 42], [2, 34], [8, 48], [26, 56]], E.wind); baP(c, [[52, 42], [78, 34], [72, 48], [54, 56]], E.wind);
    baE(c, 40, 50, 15, 20, '#f4f6fa');
    baE(c, 40, 44, 15, 12, '#3a5fa8');
    baP(c, [[34, 26], [38, 12], [40, 22], [42, 10], [46, 26]], '#e8602c');       // crest
    baE(c, 40, 32, 10, 9, '#3a5fa8');
    baP(c, [[38, 35], [40, 42], [42, 35]], '#f2b035');
    baEyes(c, 40, 30, 8, 2.2, p);
  },
  abacowl(c, p) {
    const E = BATTLE_ART_EL;
    baE(c, 40, 50, 21, 24, '#aab4c0');
    for (let r = 0; r < 4; r++) for (let k = 0; k < 4; k++) baE(c, 30 + k * 7, 52 + r * 6, 2.3, 2.3, r % 2 ? E.wind : '#e8d8a0'); // bead feathers
    baP(c, [[22, 38], [14, 56], [24, 62]], '#7d8794'); baP(c, [[58, 38], [66, 56], [56, 62]], '#7d8794');
    baE(c, 40, 30, 17, 15, '#b9c2cd');
    baP(c, [[26, 20], [22, 8], [33, 16]], '#7d8794'); baP(c, [[54, 20], [58, 8], [47, 16]], '#7d8794');
    baE(c, 32, 30, 7, 7, '#e8d8a0'); baE(c, 48, 30, 7, 7, '#e8d8a0');
    baEyes(c, 40, 30, 16, 3.2, p, '#fff');
    baP(c, [[37, 36], [40, 44], [43, 36]], '#e8602c');
    baR(c, 30, 70, 8, 5, '#e8602c', 1); baR(c, 42, 70, 8, 5, '#e8602c', 1);
  },
  rootrace(c, p) {
    const E = BATTLE_ART_EL;
    baLine(c, [[56, 66], [70, 70], [76, 60]], '#6b4a26', 3.4);                    // root tail
    baE(c, 40, 52, 26, 22, '#8a6a3a');
    for (let r = 0; r < 4; r++) for (let k = 0; k < 5 - (r % 2); k++) baP(c, [[22 + k * 9 + (r % 2) * 4.5, 36 + r * 8], [26.5 + k * 9 + (r % 2) * 4.5, 31 + r * 8], [31 + k * 9 + (r % 2) * 4.5, 36 + r * 8], [26.5 + k * 9 + (r % 2) * 4.5, 41 + r * 8]], r % 2 ? E.nature : '#a07c46');
    baE(c, 40, 66, 12, 8, '#d2b48a');                                             // face
    baE(c, 40, 71, 4, 3, '#4a3320');
    baEyes(c, 40, 63, 10, 1.9, p);
    baE(c, 22, 72, 6, 4, '#6b4a26'); baE(c, 58, 72, 6, 4, '#6b4a26');
  },
  nimbridge(c, p) {
    const E = BATTLE_ART_EL;
    baE(c, 22, 72, 12, 5, '#e6f1f8'); baE(c, 40, 74, 14, 6, '#f4f9fc'); baE(c, 58, 72, 12, 5, '#e6f1f8'); // cloud
    baLine(c, [[36, 62], [36, 74]], '#6f8fb0', 2.2); baLine(c, [[44, 62], [44, 74]], '#6f8fb0', 2.2);       // legs
    baE(c, 40, 52, 16, 14, '#dfeaf5');
    baP(c, [[26, 50], [8, 56], [26, 62]], E.wind); baP(c, [[54, 50], [72, 56], [54, 62]], E.wind);
    baLine(c, [[40, 44], [34, 30], [40, 18]], '#dfeaf5', 6); baLine(c, [[40, 44], [34, 30], [40, 18]], '#aac4de', 2.4);
    baE(c, 41, 14, 6, 6, '#f4f9fc');
    baP(c, [[44, 13], [58, 16], [44, 18]], '#f2b035');
    baEyes(c, 40, 12, 5, 1.6, p);
    baP(c, [[38, 8], [34, 2], [42, 6]], E.water);
  },
  flowtter(c, p) {
    const E = BATTLE_ART_EL;
    baE(c, 66, 66, 10, 4, '#2d6fb3');                                             // tail
    baE(c, 40, 54, 17, 20, '#6b4f3a');
    baE(c, 40, 58, 10, 13, '#e8d2a8');
    baE(c, 40, 30, 15, 13, '#7a5a42');
    baE(c, 27, 21, 4, 4, '#7a5a42'); baE(c, 53, 21, 4, 4, '#7a5a42');
    baE(c, 40, 36, 8, 5, '#e8d2a8');
    baE(c, 40, 34, 3, 2, '#2b1b17');
    baEyes(c, 40, 27, 10, 2.2, p);
    baLine(c, [[34, 37], [24, 36]], '#2b1b17', 1); baLine(c, [[46, 37], [56, 36]], '#2b1b17', 1);
    baR(c, 22, 50, 6, 14, '#7a5a42', 3); baR(c, 52, 50, 6, 14, '#7a5a42', 3);
    baE(c, 31, 74, 7, 3, E.water); baE(c, 49, 74, 7, 3, E.water);               // webbed feet
  },
  forgelynx(c, p) {
    const E = BATTLE_ART_EL;
    baE(c, 40, 56, 17, 18, '#d98a3a');
    baLine(c, [[30, 50], [36, 52]], '#7a3a1a', 2); baLine(c, [[50, 50], [44, 52]], '#7a3a1a', 2);
    baLine(c, [[30, 60], [36, 61]], '#7a3a1a', 2); baLine(c, [[50, 60], [44, 61]], '#7a3a1a', 2);
    baP(c, [[22, 30], [22, 12], [34, 22]], '#d98a3a'); baP(c, [[58, 30], [58, 12], [46, 22]], '#d98a3a');
    baP(c, [[22, 12], [20, 3], [25, 10]], E.fire); baP(c, [[58, 12], [60, 3], [55, 10]], E.fire); // ember tufts
    baE(c, 40, 32, 17, 14, '#d98a3a');
    baP(c, [[24, 36], [18, 44], [30, 42]], '#f2d28a'); baP(c, [[56, 36], [62, 44], [50, 42]], '#f2d28a');
    baE(c, 40, 38, 5, 4, '#f4e4c0'); baE(c, 40, 36, 2, 1.5, '#2b1b17');
    baEyes(c, 40, 30, 12, 2.4, p, '#f2e04a');
    baE(c, 30, 74, 7, 3, '#b86a22'); baE(c, 50, 74, 7, 3, '#b86a22');
    baE(c, 40, 68, 5, 4, E.fire);
  },
  pixifly(c, p) {
    const E = BATTLE_ART_EL;
    for (const s of [-1, 1]) for (let r = 0; r < 3; r++) for (let k = 0; k < 2; k++) baR(c, s > 0 ? 50 + k * 10 : 20 - k * 10, 26 + r * 11 + k * 3, 9, 9, (r + k) % 2 ? E.nature : '#9ad06a', 1);
    baE(c, 40, 46, 9, 12, '#4a3a2a');
    baE(c, 40, 62, 11, 11, E.fire); baE(c, 40, 62, 6, 6, '#ffe36a');             // glowing abdomen
    baE(c, 40, 30, 9, 8, '#5a4a38');
    baLine(c, [[36, 24], [30, 12]], BATTLE_ART_INK, 1.6); baLine(c, [[44, 24], [50, 12]], BATTLE_ART_INK, 1.6);
    baR(c, 28, 9, 5, 5, E.fire, 1); baR(c, 47, 9, 5, 5, E.fire, 1);
    baEyes(c, 40, 30, 8, 2.4, p, '#ffe36a');
  },
  stratamole(c, p) {
    const E = BATTLE_ART_EL;
    baR(c, 6, 62, 68, 6, '#7a5230', 1); baR(c, 6, 68, 68, 6, '#a8763c', 1); baR(c, 6, 74, 68, 4, '#5a3a20', 1); // strata
    baE(c, 40, 48, 22, 20, '#5b4636');
    baE(c, 40, 52, 13, 13, '#7a6048');
    baE(c, 40, 32, 15, 12, '#5b4636');
    baE(c, 40, 40, 6, 5, '#e89aa0');
    baEyes(c, 40, 30, 12, 1.4, p);
    baP(c, [[16, 56], [6, 54], [8, 60], [6, 66]], '#eadfc6'); baP(c, [[64, 56], [74, 54], [72, 60], [74, 66]], '#eadfc6'); // claws
    baR(c, 14, 48, 10, 14, '#5b4636', 4); baR(c, 56, 48, 10, 14, '#5b4636', 4);
    baE(c, 40, 24, 5, 3, E.earth);
  },
  pipeel(c, p) {
    const E = BATTLE_ART_EL;
    const seg = [[40, 66, 15], [44, 52, 13], [38, 40, 12], [44, 29, 11]];
    for (const [x, y, w] of seg) { baR(c, x - w, y - 7, w * 2, 14, '#7f8ea0', 5); baLine(c, [[x - w + 3, y - 7], [x - w + 3, y + 7]], '#4e5c6c', 1.4); baE(c, x - w + 6, y - 3, 1.2, 1.2, '#dfe6ee'); baE(c, x + w - 6, y - 3, 1.2, 1.2, '#dfe6ee'); }
    baE(c, 44, 17, 13, 9, E.water);
    baP(c, [[34, 14], [24, 8], [32, 20]], '#2d6fb3'); baP(c, [[54, 14], [64, 8], [56, 20]], '#2d6fb3');
    baEyes(c, 44, 15, 10, 2.2, p);
    baP(c, [[40, 22], [48, 22], [44, 27]], '#eadfc6');
    baE(c, 40, 76, 24, 3, 'rgba(0,0,0,0.25)');
  },
  silksentry(c, p) {
    const E = BATTLE_ART_EL;
    baLine(c, [[40, 2], [40, 30]], 'rgba(255,255,255,0.7)', 1.2);                 // thread and web
    baLine(c, [[8, 20], [40, 30], [72, 20]], 'rgba(255,255,255,0.45)', 1);
    baLine(c, [[10, 40], [40, 36], [70, 40]], 'rgba(255,255,255,0.45)', 1);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) baLine(c, [[40 + s * 10, 46 + i * 2], [40 + s * (22 + i * 3), 34 + i * 10], [40 + s * (28 + i * 2), 58 + i * 5]], '#3a2a4a', 2.4);
    baE(c, 40, 56, 16, 17, '#6a4a8a');
    baE(c, 40, 56, 7, 10, E.nature);
    baE(c, 40, 36, 10, 9, '#3a2a4a');
    baEyes(c, 40, 34, 8, 2, p, '#ff6a5a');
    baE(c, 36, 30, 1.5, 1.5, '#ff6a5a'); baE(c, 44, 30, 1.5, 1.5, '#ff6a5a');
  },
  lockadillo(c, p) {
    const E = BATTLE_ART_EL;
    baE(c, 40, 50, 28, 24, '#8e9aa8');
    for (let i = 0; i < 4; i++) baLine(c, [[20 + i * 2, 36 + i * 8], [60 - i * 2, 36 + i * 8]], '#566270', 2);
    baE(c, 40, 46, 11, 11, '#c9a43a'); baE(c, 40, 46, 7, 7, '#7d8794');          // vault dial
    baLine(c, [[40, 46], [40, 40]], BATTLE_ART_INK, 1.6); baLine(c, [[40, 46], [45, 49]], BATTLE_ART_INK, 1.6);
    for (let i = 0; i < 6; i++) { const t = i / 6 * Math.PI * 2; baE(c, 40 + Math.cos(t) * 14, 46 + Math.sin(t) * 14, 1.4, 1.4, '#566270'); }
    baE(c, 40, 66, 13, 8, '#a6b0bc');
    baP(c, [[28, 62], [24, 56], [32, 60]], '#a6b0bc'); baP(c, [[52, 62], [56, 56], [48, 60]], '#a6b0bc');
    baEyes(c, 40, 65, 10, 1.8, p);
    baE(c, 40, 71, 4, 2.4, '#2b1b17');
    baE(c, 22, 74, 6, 3, '#6b7684'); baE(c, 58, 74, 6, 3, '#6b7684');
    baE(c, 40, 74, 6, 2, E.metal);
  },
};

function battleArtKey(petId, view) { return petId === 'obsidrake' ? 'obsidrakeBack' : petId; }

// Draws a pet straight into a 2D context whose origin is the top left of an 80 x 80 box.
function battleArtDraw(c, petId, view, pose) {
  const fn = BATTLE_ART_DRAW[battleArtKey(petId, view)];
  if (!fn) return false;
  c.save();
  try { fn(c, BATTLE_ART_POSES.includes(pose) ? pose : 'idle'); } finally { c.restore(); }
  return true;
}

// A baked, whole-pixel bitmap of one pet in one pose (canvas), cached. Returns null for an unknown pet.
function battleArtSprite(petId, view, pose) {
  const key = petId + '|' + view + '|' + pose;
  let cv = battleArtCache.get(key);
  if (cv) return cv;
  cv = document.createElement('canvas');
  cv.width = cv.height = BATTLE_ART_SIZE;
  const c = cv.getContext('2d', { willReadFrequently: true });
  if (!battleArtDraw(c, petId, view, pose)) return null;
  const img = c.getImageData(0, 0, BATTLE_ART_SIZE, BATTLE_ART_SIZE), d = img.data;
  for (let i = 3; i < d.length; i += 4) d[i] = d[i] >= 96 ? 255 : 0;
  c.putImageData(img, 0, 0);
  if (battleArtCache.size >= BATTLE_ART_CACHE_MAX) battleArtCache.delete(battleArtCache.keys().next().value);
  battleArtCache.set(key, cv);
  return cv;
}

// Bakes every pose of the pets in the list ahead of time (called while the transition plays, never during the animation).
function battleArtPrebake(petIds, view) {
  for (const id of petIds) for (const pose of BATTLE_ART_POSES) battleArtSprite(id, id === 'obsidrake' ? 'back' : view, pose);
}
