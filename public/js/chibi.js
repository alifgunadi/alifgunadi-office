'use strict';

// ---------- the people as the Penpot design draws them (board "02 · Karakter & Meja") ----------
// A person is a 40 x 60 board in the design: a big head (28 x 26), a short body, flat colours, an ink outline inside every shape and two tones of
// shading on the torso (a light strip on the left, a dark band at the bottom). Everything below is drawn in the units of that board, so the numbers
// are the ones of the design: x 0..40, y 0..60, the middle of the body at x = 20, the floor (standing) at y = 57.5, the seat (sitting) at y = 47.
// The front view is the design. The back view, the profile, the walk, the seated legs and the arm poses of the animations are made from the same
// parts in the same style. Needs draw2d.js (mix), emotion-logic.js (Emotion), town-style.js (STATION_PX, read at draw time). Called by drawChar
// (characters.js) while CHIBI_LOOK is on.

const CHIBI_INK = '#3a2418', CHIBI_EYE = '#2a221b', CHIBI_LIP = '#b4574a', CHIBI_MOUTH = '#7f1d1d', CHIBI_BLUSH = '#f9a8a8';
const CHIBI_PANTS = '#334155', CHIBI_SHOE = '#1f2937', CHIBI_TIE = '#b91c1c', CHIBI_KNOT = '#991b1b';
const CHIBI_FLOOR = 57.5, CHIBI_SEAT = 47; // where the origin of drawChar is in the design board: the floor under a standing person, the seat under a seated one

// Character units per design pixel: the desk station is drawn at STATION_PX world units per design pixel and a person at P.cs, so a seated person
// has the size the design gives it against the desk (40 x 60 at a 100 x 118 station).
const chibiUnit = () => (typeof STATION_PX === 'number' ? STATION_PX : 1.5) / (P.cs || 1.45);

function chibiRectPath(x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// A rounded rectangle and an ellipse of the design (x, y, w, h of their box): fill, then the stroke inside the shape (Penpot's inner stroke) of width
// sw in ink (or the colour sc). alpha: the fill opacity of the design.
function cR(x, y, w, h, r, fill, sw, alpha, sc) {
  chibiRectPath(x, y, w, h, r);
  if (alpha !== undefined && alpha !== 1) ctx.globalAlpha = alpha;
  ctx.fillStyle = fill; ctx.fill();
  ctx.globalAlpha = 1;
  if (sw) { chibiRectPath(x + sw / 2, y + sw / 2, w - sw, h - sw, r - sw / 2); ctx.lineWidth = sw; ctx.strokeStyle = sc || CHIBI_INK; ctx.stroke(); }
}
function cE(x, y, w, h, fill, sw, alpha, sc) {
  ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, w / 2, h / 2, 0, 0, TAU);
  if (alpha !== undefined && alpha !== 1) ctx.globalAlpha = alpha;
  ctx.fillStyle = fill; ctx.fill();
  ctx.globalAlpha = 1;
  if (sw) { ctx.beginPath(); ctx.ellipse(x + w / 2, y + h / 2, Math.max(0, (w - sw) / 2), Math.max(0, (h - sw) / 2), 0, 0, TAU); ctx.lineWidth = sw; ctx.strokeStyle = sc || CHIBI_INK; ctx.stroke(); }
}
// a rectangle turned by deg degrees (clockwise, as in the design) about its middle
function cRrot(x, y, w, h, r, fill, deg) {
  if (!deg) { cR(x, y, w, h, r, fill); return; }
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(deg * Math.PI / 180);
  cR(-w / 2, -h / 2, w, h, r, fill);
  ctx.restore();
}

// An arm of the design (7 wide, rounded, with the hand at its end) from the shoulder (sx, sy) to the middle of the hand (hx, hy). At rest
// (the hand straight below, 12 down) it is exactly the arm of the design: R 5 32 7 15 and the hand E 5 44 7 6.
function chibiArm(sx, sy, hx, hy, col, skin) {
  const dx = hx - sx, dy = hy - sy, L = Math.hypot(dx, dy);
  ctx.save(); ctx.translate(sx, sy); ctx.rotate(Math.atan2(-dx, dy));
  cR(-3.5, -3, 7, L + 3, 3, col, 1.2);
  ctx.restore();
  cE(hx - 3.5, hy - 3, 7, 6, skin, 1);
}

// The colours of one person, made once per role (the darker tones are mixed from the role colours as the design does).
const chibiTones = new Map();
function chibiTone(role) {
  let c = chibiTones.get(role);
  if (c) return c;
  const col = role.color;
  c = {
    neck: mix(role.skin, -0.12), dark: mix(col, -0.22), light: mix(col, 0.35), far: mix(col, -0.15),
    pants: role.pants || (role.outfit === 'dress' ? role.skin : CHIBI_PANTS),
  };
  c.farPants = role.outfit === 'dress' ? mix(role.skin, -0.1) : mix(c.pants, -0.15);
  chibiTones.set(role, c);
  return c;
}

// ---- the front view (the design) and the back view

// Hair behind the head and the body (front view): long, wavy, the longer bob of Lead UI, a ponytail.
function chibiHairBehind(role) {
  const h = role.hair, hs = role.hs;
  if (hs === 'wavy') { cE(2, 6, 36, 34, h, 1); cE(1, 28, 10, 13, h, 1); cE(29, 28, 10, 13, h, 1); }
  else if (hs === 'long') cE(2, 5, 36, 42, h, 1);
  else if (hs === 'lob') cE(3, 7, 34, 27, h, 1);
  else if (hs === 'pony') cE(28, 10, 10, 22, h, 1);
}

// The clothes over the torso (front view).
function chibiOutfit(role, c) {
  const oc = role.outfit;
  if (oc === 'blazer') {
    cR(16, 30, 8, 15, 2, '#ffffff', 0.8);
    cR(13, 30, 4, 14, 1, c.dark); cR(23, 30, 4, 14, 1, c.dark);
    cE(19.2, 43, 1.6, 1.6, CHIBI_INK);
  } else if (oc === 'tie') {
    cR(15, 30, 10, 14, 2, '#ffffff', 0.8);
    cR(19, 33, 2.8, 11, 1, CHIBI_TIE, 0.6);
    cR(18.4, 31, 4, 3.6, 1, CHIBI_KNOT);
    cR(15, 29.5, 4.5, 3, 1, '#ffffff', 0.6); cR(20.5, 29.5, 4.5, 3, 1, '#ffffff', 0.6);
  } else if (oc === 'polo') {
    cR(14, 29.5, 6, 4.5, 1, c.light, 0.7); cR(20, 29.5, 6, 4.5, 1, c.light, 0.7);
    cR(19.4, 33, 1.3, 8, 0, c.dark);
    cE(19.2, 36, 1.8, 1.8, '#ffffff'); cE(19.2, 39.5, 1.8, 1.8, '#ffffff');
  } else if (oc === 'blouse') {
    cE(14, 27.5, 12, 7, role.skin, 0.8);
    cR(12, 31, 16, 4, 2, c.light, 0.7);
    cE(18.6, 34, 3, 3, '#ffffff', 0.6);
  } else if (oc === 'dress') {
    cE(14, 27.5, 12, 7, role.skin, 0.8);
    cR(10, 39, 20, 3, 1, c.dark);
    cE(18.6, 38.6, 3, 4, '#fde68a', 0.5);
  }
}

// The hair on the head after the cap (front view).
function chibiHairFront(role) {
  const h = role.hair, hs = role.hs;
  if (hs === 'side') { cE(8, 4.5, 17, 7, h); cR(6, 8, 3.5, 8, 2, h, 1); cR(30.5, 8, 3.5, 8, 2, h, 1); }
  else if (hs === 'quiff') { cE(11, -6, 20, 11, h, 1); cE(8, 4.5, 17, 6, h); cR(6, 8, 3.5, 7, 2, h, 1); cR(30.5, 8, 3.5, 7, 2, h, 1); }
  else if (hs === 'undercut') { cE(8, -5, 24, 13, h, 1); cE(6.5, 8, 3.5, 9, h, 0, 0.35); cE(30, 8, 3.5, 9, h, 0, 0.35); }
  else if (hs === 'wave') { cE(5, -2, 12, 10, h, 1); cE(14, -4, 12, 10, h, 1); cE(23, -2, 12, 10, h, 1); }
  else if (hs === 'long' || hs === 'wavy') { cR(7, 3, 26, 8, 3, h); cR(4, 8, 6, 20, 3, h, 1); cR(30, 8, 6, 20, 3, h, 1); }
  else if (hs === 'lob') { cR(7, 3, 26, 8, 3, h); cR(4, 8, 6, 16, 3, h, 1); cR(30, 8, 6, 16, 3, h, 1); }
  else if (hs === 'bob' || hs === 'pony') cR(8, 3, 24, 7, 3, h);
  else if (hs === 'bun') { cE(13, -9, 14, 12, h, 1); cR(8, 3, 24, 7, 3, h); }
  if (hs === 'pony') cE(30, 9, 4, 4, role.color, 0.6); // the hair tie
}

// The face for a mood (emotion-logic.js), front view. ex: how far the eyes look sideways.
function chibiFace(role, emo, ex, talk) {
  const E = Emotion, h = role.hair;
  const brow = (deg) => { cRrot(11, 12.4, 6, 1.5, 1, h, deg); cRrot(23, 12.4, 6, 1.5, 1, h, -deg); };
  if (emo === E.SLEEPY) {
    cR(11.5, 19, 5.5, 1.6, 1, CHIBI_INK); cR(23.5, 19, 5.5, 1.6, 1, CHIBI_INK);
  } else if (emo === E.HAPPY) {
    for (const x of [11.5, 23.5]) { cE(x + ex, 17.5, 5.5, 4, CHIBI_INK); cE(x - 0.5 + ex, 19.5, 6.5, 4, role.skin); }
    brow(0);
  } else if (emo === E.EXCITED || emo === E.SURPRISED) {
    for (const x of [11.5, 23.5]) { cE(x, 15, 5.5, 8, '#ffffff', 1); cE(x + 1.4 + ex * 0.6, 17.6, 2.8, 3.6, CHIBI_INK); }
    brow(0);
  } else if (emo === E.FOCUSED) {
    for (const x of [11.5, 23.5]) { cE(x + ex, 17.5, 5, 4, CHIBI_EYE); cE(x + 1 + ex, 18, 1.6, 1.4, '#ffffff'); }
    brow(10);
  } else if (emo === E.WAITING) {
    for (const x of [11.5, 23.5]) { cE(x + ex, 16, 5, 6, CHIBI_EYE); cE(x + 1 + ex, 16.6, 2, 2, '#ffffff'); }
    brow(-6);
  } else {
    for (const x of [11.5, 23.5]) { cE(x + ex, 16, 5, 6.5, CHIBI_EYE); cE(x + 1 + ex, 16.8, 2, 2, '#ffffff'); }
    brow(emo === E.SAD ? -14 : 0);
  }
  cE(9, 21.5, 5.5, 3, CHIBI_BLUSH, 0, 0.65); cE(25.5, 21.5, 5.5, 3, CHIBI_BLUSH, 0, 0.65);
  if (role.stubble) cE(11, 22, 18, 7, h, 0, 0.28);
  if (talk) cE(18, 23, 4, 4, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP);
  else if (emo === E.HAPPY) { cE(15.5, 22.5, 9, 5.5, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP); cR(17, 22.7, 6, 2, 1, '#ffffff'); }
  else if (emo === E.EXCITED) { cE(15, 22, 10, 7, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP); cR(16.5, 22.3, 7, 2.4, 1, '#ffffff'); }
  else if (emo === E.SURPRISED) cE(18, 23, 4, 5, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP);
  else if (emo === E.WAITING) cE(18.5, 23.5, 3, 3.2, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP);
  else if (emo === E.SLEEPY) cE(18.5, 24, 3, 2.4, CHIBI_LIP);
  else if (emo === E.FOCUSED) cR(18, 24.2, 4, 1.4, 1, CHIBI_LIP);
  else if (emo === E.SAD) { cR(17.5, 25, 5, 1.4, 1, CHIBI_LIP); cE(14, 21, 2.4, 3.6, '#7dd3fc', 0.5, 1, '#0284c7'); }
  else cR(17.5, 24, 5, 1.5, 1, CHIBI_LIP);
  if (role.glasses) { cE(9.5, 14, 10.5, 9.5, '#ffffff', 1.2, 0.15); cE(20.5, 14, 10.5, 9.5, '#ffffff', 1.2, 0.15); cR(19.6, 17.4, 1.6, 1.3, 0, CHIBI_INK); }
  if (role.hs === 'bob') { cE(4.32, 4.08, 7, 21.84, h); cE(28.68, 4.08, 7, 21.84, h); } // the bob's side locks come over the face
}

// The head seen from the front (the design) or from behind.
function chibiHead(role, back, emo, ex, talk) {
  const h = role.hair, hs = role.hs;
  cE(4, 13, 5, 7, role.skin, 1); cE(31, 13, 5, 7, role.skin, 1);
  if (!back) {
    cE(6, 2, 28, 26, role.skin, 1.3);
    cE(5.5, -1, 29, 14.5, h, 1.1);
    chibiHairFront(role);
    chibiFace(role, emo, ex, talk);
    return;
  }
  if (hs === 'undercut') { cE(6, 2, 28, 26, role.skin, 1.3); cE(6, 2, 28, 26, h, 1.3, 0.35); cE(5.5, -2, 29, 16, h, 1.1); return; }
  cE(6, 2, 28, 26, h, 1.3);
  cE(5.5, -1, 29, 14.5, h, 1.1);
  if (hs === 'quiff') cE(11, -6, 20, 11, h, 1);
  else if (hs === 'wave') { cE(5, -2, 12, 10, h, 1); cE(14, -4, 12, 10, h, 1); cE(23, -2, 12, 10, h, 1); }
  else if (hs === 'bun') cE(13, -9, 14, 12, h, 1);
  else if (hs === 'bob') cR(5, 8, 30, 20, 8, h, 1);
  else if (hs === 'pony') { cE(15.5, 20, 9, 20, h, 1); cE(17.5, 19, 5, 4, role.color, 0.6); }
}

// Long hair seen from behind falls over the back (drawn after the torso).
function chibiHairOverBack(role) {
  const h = role.hair, hs = role.hs;
  if (hs === 'long') cE(2, 5, 36, 42, h, 1);
  else if (hs === 'wavy') { cE(2, 6, 36, 34, h, 1); cE(1, 28, 10, 13, h, 1); cE(29, 28, 10, 13, h, 1); }
  else if (hs === 'lob') cE(3, 7, 34, 27, h, 1);
}

// The hands of a social emote (o.act from actPose, interact-logic.js) in the front and back view, from rest (u 0) to the gesture (u 1). The other
// one is in front of or behind the body here, so a hand that reaches for it goes forward and out to the right, where it shows from either side.
function chibiActHands(act) {
  const L = [8.5, 47], R = [31.5, 47], u = act.u, w = act.w;
  const to = (from, x, y) => [from[0] + (x - from[0]) * u, from[1] + (y - from[1]) * u];
  let lh = L, rh = R, held = null;
  if (act.kind === 'wave') rh = to(R, 34 + 2.5 * w, 17);
  else if (act.kind === 'five') rh = to(R, 31, 14);
  else if (act.kind === 'cheer') { lh = to(L, 7, 16 - 3 * w); rh = to(R, 33, 16 - 3 * w); }
  else if (act.kind === 'hug') { lh = to(L, 15, 39); rh = to(R, 25, 39); }
  else if (act.kind === 'hold') rh = to(R, 34, 41);
  else if (act.kind === 'give' || act.kind === 'take') held = rh = to(R, 33, 38);
  else if (act.kind === 'sip') held = rh = to(R, 29 - 3 * w, 46 - 14 * w); // as the coffee of the lounge: up to the mouth and down
  else if (act.kind === 'smell') held = rh = to(R, 30 - 5 * w, 38 - 7 * w);
  return { lh, rh, mug: act.prop === 'mug' ? held : null, flower: act.prop === 'flower' ? held : null, sip: act.kind === 'sip' ? w : 0 };
}

// The same in the profile (facing right, the other one ahead): the near hand, and the far one for the gestures with both hands (null: as it was).
function chibiActProfile(act) {
  const u = act.u, w = act.w;
  const to = (x, y) => [20 + (x - 20) * u, 46.5 + (y - 46.5) * u];
  let near = to(20, 46.5), far = null, held = null;
  if (act.kind === 'wave') near = to(26 + 2.5 * w, 18);
  else if (act.kind === 'five') near = to(31, 21);
  else if (act.kind === 'cheer') { near = to(23, 15 - 3 * w); far = to(17, 15 - 3 * w); }
  else if (act.kind === 'hug') { near = to(32, 37); far = to(30, 35); }
  else if (act.kind === 'hold') near = to(31, 43);
  else if (act.kind === 'give' || act.kind === 'take') held = near = to(32, 38);
  else if (act.kind === 'sip') held = near = to(28, 44 - 17 * w);
  else if (act.kind === 'smell') held = near = to(32 - 2 * w, 38 - 8 * w);
  return { near, far, mug: act.prop === 'mug' ? held : null, flower: act.prop === 'flower' ? held : null, sip: act.kind === 'sip' ? w : 0 };
}

// A flower held at the hand m (design units): the stem goes up from the hand to a pink bloom, a leaf on the side.
function chibiFlower(m) {
  const x = m[0] + 1, y = m[1] - 12;
  ctx.strokeStyle = '#15803d'; ctx.lineWidth = 1.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(m[0], m[1] - 1); ctx.lineTo(x, y + 2); ctx.stroke();
  cE(m[0] - 4, m[1] - 8, 4.5, 2.6, '#22c55e', 0.6);
  for (let i = 0; i < 5; i++) { const ang = i / 5 * TAU - Math.PI / 2; cE(x + Math.cos(ang) * 2.4 - 2, y + Math.sin(ang) * 2.4 - 2, 4, 4, '#f472b6', 0.6); }
  cE(x - 1.5, y - 1.5, 3, 3, '#facc15', 0.5);
}

// Where the hands are for an animation (front and back view). Rest: straight down beside the body, as in the design.
function chibiHands(o, live, t, walkSw) {
  if (o.act) return chibiActHands(o.act);
  let lh = [8.5, 47 + walkSw * 2], rh = [31.5, 47 - walkSw * 2], mug = null, sip = 0;
  if (o.anim === 'type') {
    const ty = live ? Math.floor(t / 140 + o.seed) % 2 : 0;
    lh = [13, 44 + (ty ? 1.5 : 0)]; rh = [27, 44 + (ty ? 0 : 1.5)];
  } else if (o.anim === 'coffee') {
    const c = live ? (t / 1000 + o.seed) % 12 : 9;
    if (c < 2.4) rh = [31, 36 + (live ? Math.sin(t / 120) * 0.8 : 0)]; // pressing the machine button
    else { sip = (c > 5 && c < 7) ? Math.sin((c - 5) / 2 * Math.PI) : 0; rh = [29 - 3 * sip, 46 - 14 * sip]; mug = rh; }
  } else if (o.anim === 'stretch') {
    const c = live ? (t / 1000 + o.seed * 1.3) % 12 : 99, u = c < 1.8 ? Math.sin(c / 1.8 * Math.PI) : 0;
    lh = [8.5 - 2 * u, 47 - 33 * u]; rh = [31.5 + 2 * u, lh[1]];
  } else if (o.anim === 'chat') {
    const g = live ? Math.sin(t / 260 + o.seed) * 3 : 0;
    rh = [32 + g, 42 - Math.abs(g)];
  } else if (o.anim === 'watch') { // a controller in both hands, now and then a cheer with the arms up
    lh = [14, 44]; rh = [26, 44];
    const c = live ? (t / 1000 + o.seed * 1.7) % 14 : 99, u = c < 1.2 ? Math.sin(c / 1.2 * Math.PI) : 0;
    if (u > 0) { lh = [7, 44 - 30 * u]; rh = [33, lh[1]]; }
  } else if (o.anim === 'game') { // both hands on the controls of the arcade machine
    const j = live ? Math.sin(t / 95 + o.seed) * 1.4 : 0, k2 = live ? Math.sin(t / 130 + o.seed * 2) * 1.2 : 0;
    lh = [14 + k2, 42 + j]; rh = [26 - j, 42 + k2];
  }
  return { lh, rh, mug, sip };
}

function chibiMug(m, live, t, sip, seed) {
  cR(m[0] - 3.5, m[1] - 8, 7, 8, 2, '#ffffff', 0.8);
  cR(m[0] - 3, m[1] - 7.5, 6, 2.2, 1, '#6b4a35');
  if (live && !sip) {
    ctx.strokeStyle = 'rgba(100,116,139,0.55)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
    for (let i = 0; i < 2; i++) {
      const ph = (t / 900 + i * 0.5 + seed) % 1;
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath(); ctx.moveTo(m[0] - 1.5 + i * 3, m[1] - 10 - ph * 8); ctx.lineTo(m[0] - 0.5 + i * 3, m[1] - 13 - ph * 8); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
}

// Front or back view: standing, sitting, walking toward or away from the viewer. Returns the y of the top of the head (design units).
function chibiFrontBack(role, o, emo, live, t) {
  const c = chibiTone(role), back = o.face === 'back', walk = o.pose === 'walk';
  const ph = Math.round(o.ph / (Math.PI / 2)) * (Math.PI / 2); // the walk is in four steps (stand, step, stand, step), like the sprites it imitates
  const wsw = walk ? Math.round(Math.sin(ph)) : 0, wbob = walk ? Math.abs(Math.cos(ph)) * 1.6 : 0;
  const lb = o.laugh && live ? Math.sin(t / 55) * 1.2 : 0;
  const nod = o.nod && live ? Math.max(0, Math.sin(t / 150)) * 1.4 : 0;
  const by = (live ? Math.sin(t / 650 + o.seed) * 0.7 : 0) + lb - wbob; // the body above the legs: breathing, a laugh, the bob of the walk
  if (!back) { ctx.save(); ctx.translate(0, by); chibiHairBehind(role); ctx.restore(); }
  // legs: the foot that steps is lifted
  const lL = Math.max(0, wsw) * 3, lR = Math.max(0, -wsw) * 3;
  cR(13, 47, 6, 10 - lL, 2, c.pants, 1); cR(21, 47, 6, 10 - lR, 2, c.pants, 1);
  cE(11, 54 - lL, 9, 5, CHIBI_SHOE, 1); cE(20, 54 - lR, 9, 5, CHIBI_SHOE, 1);
  if (o.speak && o.look) ctx.translate(o.look * 1.6, 0); // the speaker leans toward the listener
  // a bow (o.bow 0..2): the body above the hip is foreshortened and the head dips; the legs stay
  const bow = walk ? 0 : (o.bow || 0), bowS = 1 - 0.13 * bow;
  if (bow) { ctx.save(); ctx.translate(0, CHIBI_SEAT); ctx.scale(1 + 0.04 * bow, bowS); ctx.translate(0, -CHIBI_SEAT); }
  ctx.save(); ctx.translate(0, by);
  if (role.outfit === 'dress') cR(7, 39, 26, 13, 6, role.color, 1.2);
  const hands = chibiHands(o, live, t, back ? -wsw : wsw);
  const inFront = (hnd) => !back && hnd[0] > 11 && hnd[0] < 29; // a hand in front of the body is drawn after it
  if (!inFront(hands.lh)) chibiArm(8.5, 35, hands.lh[0], hands.lh[1], role.color, role.skin);
  if (!inFront(hands.rh)) chibiArm(31.5, 35, hands.rh[0], hands.rh[1], role.color, role.skin);
  cR(10, 30, 20, 20, 7, role.color, 1.2);
  cR(12, 32, 3, 14, 1.5, '#ffffff', 0, 0.22);
  cR(10, 43, 20, 7, 4, '#000000', 0, 0.12);
  if (!back) { cR(17, 26, 6, 6, 2, c.neck, 1); chibiOutfit(role, c); }
  else if (role.outfit === 'dress') cR(10, 39, 20, 3, 1, c.dark);
  if (inFront(hands.lh)) chibiArm(8.5, 35, hands.lh[0], hands.lh[1], role.color, role.skin);
  if (inFront(hands.rh)) chibiArm(31.5, 35, hands.rh[0], hands.rh[1], role.color, role.skin);
  const shows = (h) => !!h && (!back || h[0] > 30 || h[0] < 10); // seen from behind, only what is held out beside the body shows
  if (shows(hands.mug)) chibiMug(hands.mug, live, t, hands.sip, o.seed);
  if (shows(hands.flower)) chibiFlower(hands.flower);
  if (bow) ctx.translate(0, 2.5 * bow); // the head dips on top of the foreshortening
  ctx.translate(0, nod);
  const talk = !back && !!o.speak && live && (emo === Emotion.NEUTRAL || emo === Emotion.FOCUSED) && Math.sin(t / 180 + o.seed) > 0.2;
  chibiHead(role, back, emo, (o.look || 0) * 1.5, talk);
  if (back) chibiHairOverBack(role);
  ctx.restore();
  if (bow) ctx.restore();
  let top = -1 + by + nod;
  if (bow) top = CHIBI_SEAT + (top + 2.5 * bow - CHIBI_SEAT) * bowS;
  return top;
}

// ---- the profile (facing right; a mirrored person is drawn flipped)

function chibiProfileHead(role, emo, talk) {
  const h = role.hair, hs = role.hs, E = Emotion;
  // hair behind the head
  if (hs === 'long') cE(4, 5, 22, 40, h, 1);
  else if (hs === 'wavy') { cE(4, 6, 22, 34, h, 1); cE(2, 28, 10, 13, h, 1); }
  else if (hs === 'lob') cE(5, 7, 22, 26, h, 1);
  else if (hs === 'pony') { cE(0, 8, 10, 20, h, 1); cE(7, 11, 4, 4, role.color, 0.6); }
  else if (hs === 'bun') cE(1, -4, 13, 12, h, 1);
  cE(7, 2, 27, 26, role.skin, 1.3);
  if (hs === 'undercut') { cE(6, 2, 14, 22, h, 0, 0.35); cE(8, -5, 23, 13, h, 1); }
  else { cE(5.5, -1, 27, 15, h, 1.1); cE(6, 2, 13, 21, h, 1); }
  cE(14, 13, 5, 7, role.skin, 1);
  if (hs === 'side') { cE(17, 4.5, 15, 6.5, h); cR(18.5, 8, 3, 8, 2, h, 1); }
  else if (hs === 'quiff') { cE(15, -6, 18, 11, h, 1); cE(17, 4.5, 14, 6, h); }
  else if (hs === 'undercut') cE(18, 8, 3.5, 9, h, 0, 0.35);
  else if (hs === 'wave') { cE(5, -2, 12, 10, h, 1); cE(13, -4, 12, 10, h, 1); cE(21, -2, 12, 10, h, 1); }
  else cR(16, 3, 17, 8, 3, h);
  if (hs === 'bob') cE(7, 4, 10, 21.84, h);
  // the face: one eye, the brow, the blush, the mouth
  const brow = (deg) => cRrot(25.5, 12.4, 6, 1.5, 1, h, -deg);
  if (emo === E.SLEEPY) cR(26.5, 19, 5, 1.6, 1, CHIBI_INK);
  else if (emo === E.HAPPY) { cE(26.5, 17.5, 5, 4, CHIBI_INK); cE(26, 19.5, 6, 4, role.skin); brow(0); }
  else if (emo === E.EXCITED || emo === E.SURPRISED) { cE(26, 15, 5, 8, '#ffffff', 1); cE(27.6, 17.6, 2.6, 3.6, CHIBI_INK); brow(0); }
  else if (emo === E.FOCUSED) { cE(26.5, 17.5, 4.5, 4, CHIBI_EYE); cE(27.5, 18, 1.6, 1.4, '#ffffff'); brow(10); }
  else { cE(26.5, 16, 4.5, emo === E.WAITING ? 6 : 6.5, CHIBI_EYE); cE(27.5, 16.8, 2, 2, '#ffffff'); brow(emo === E.WAITING ? -6 : emo === E.SAD ? -14 : 0); }
  cE(22, 21.5, 5, 3, CHIBI_BLUSH, 0, 0.65);
  if (role.stubble) cE(20, 21, 12, 7, h, 0, 0.28);
  if (talk) cE(25.5, 23, 3.5, 4, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP);
  else if (emo === E.HAPPY || emo === E.EXCITED) { cE(23.5, 22.5, 5.5, 5, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP); cR(24, 22.7, 4.5, 1.8, 0.8, '#ffffff'); }
  else if (emo === E.SURPRISED || emo === E.WAITING) cE(25.5, 23.5, 3, 3.4, CHIBI_MOUTH, 0.6, 1, CHIBI_LIP);
  else if (emo === E.SAD) { cR(25.5, 25, 3.5, 1.4, 1, CHIBI_LIP); cE(24.5, 20.5, 2.4, 3.6, '#7dd3fc', 0.5, 1, '#0284c7'); }
  else cR(25.5, 24, 3.5, 1.5, 1, CHIBI_LIP);
  if (role.glasses) { cR(17, 17.5, 6.5, 1.2, 0.5, CHIBI_INK); cE(23.5, 14, 10, 9.5, '#ffffff', 1.2, 0.15); }
}

function chibiProfile(role, o, emo, live, t) {
  const c = chibiTone(role), walk = o.pose === 'walk', sit = o.pose === 'sit';
  const ph = Math.round(o.ph / (Math.PI / 2)) * (Math.PI / 2);
  const sw = walk ? Math.round(Math.sin(ph)) : 0, wbob = walk ? Math.abs(Math.cos(ph)) * 1.6 : 0;
  const lb = o.laugh && live ? Math.sin(t / 55) * 1.2 : 0;
  const by = (live ? Math.sin(t / 650 + o.seed) * 0.7 : 0) + lb - wbob;
  const legA = walk ? 0.45 * sw : 0.12, armA = walk ? 0.5 * sw : 0;
  const leg = (dx, a, col) => { // a standing leg from the hip, the shoe pointing forward
    ctx.save(); ctx.translate(20 + dx, CHIBI_SEAT); ctx.rotate(a);
    cR(-3, 0, 6, 10, 2, col, 1); cE(-3.5, 7, 10, 5, CHIBI_SHOE, 1);
    ctx.restore();
  };
  const seatedLeg = (dx, col) => { cR(17 + dx, 43.5, 15, 6.5, 3, col, 1); cR(26 + dx, 46, 6.5, 11, 3, col, 1); cE(25 + dx, 54, 10, 5, CHIBI_SHOE, 1); };
  // a bow (o.bow 0..2): the body above the hip leans forward about the hip, the legs stay
  const bowA = walk ? 0 : (o.bow || 0) * 0.2;
  const lean = () => { ctx.translate(0, by); if (bowA) { ctx.translate(20, CHIBI_SEAT); ctx.rotate(bowA); ctx.translate(-20, -CHIBI_SEAT); } };
  const act = o.act ? chibiActProfile(o.act) : null; // a social emote (interact.js)
  // the far side: arm and leg, a little darker
  const farHand = act && act.far ? act.far : [20 - 12 * Math.sin(-armA), 34.5 + 12 * Math.cos(armA)];
  ctx.save(); lean(); chibiArm(20, 34.5, farHand[0], farHand[1], c.far, mix(role.skin, -0.08)); ctx.restore();
  if (sit) seatedLeg(-2.5, c.farPants); else leg(-1.5, walk ? legA : 0.12, c.farPants);
  ctx.save(); lean();
  if (role.outfit === 'dress') cR(10, 39, 21, 13, 6, role.color, 1.2);
  cR(13, 30, 15, 20, 7, role.color, 1.2);
  cR(15, 32, 3, 14, 1.5, '#ffffff', 0, 0.22);
  cR(13, 43, 15, 7, 4, '#000000', 0, 0.12);
  cR(18, 26, 6, 6, 2, c.neck, 1);
  const oc = role.outfit;
  if (oc === 'blazer') cR(22.5, 31, 3, 13, 1, c.dark);
  else if (oc === 'tie') { cR(22, 29.5, 5, 3, 1, '#ffffff', 0.6); cR(25.5, 32, 2.4, 11, 1, CHIBI_TIE, 0.6); }
  else if (oc === 'polo') cR(21.5, 29.5, 6, 4.5, 1, c.light, 0.7);
  else if (oc === 'blouse') cR(13, 31, 15, 4, 2, c.light, 0.7);
  else if (oc === 'dress') cR(13, 39, 15, 3, 1, c.dark);
  const talk = !!(o.speak || o.laugh) && live && Math.sin(t / 180 + o.seed) > 0.1;
  ctx.save(); if (o.nod && live) ctx.translate(0, Math.max(0, Math.sin(t / 150)) * 1.4);
  chibiProfileHead(role, emo, talk);
  ctx.restore();
  ctx.restore();
  // the near leg, then the near arm
  if (sit) seatedLeg(0, c.pants); else leg(1.5, walk ? -legA : -0.12, c.pants);
  let hand = [20 - 12 * Math.sin(armA), 34.5 + 12 * Math.cos(armA)];
  if (sit) hand = o.anim === 'type' ? [29, 41 + (live && Math.floor(t / 140 + o.seed) % 2 ? 1.5 : 0)] : [25, 44];
  if (!walk && o.speak && live) { const g = Math.sin(t / 230 + o.seed) * 3; hand = [28 + g, 40 - Math.abs(g)]; }
  if (act) hand = act.near;
  ctx.save(); lean(); chibiArm(20, 34.5, hand[0], hand[1], role.color, role.skin);
  if (act && act.mug) chibiMug(act.mug, live, t, act.sip, o.seed);
  if (act && act.flower) chibiFlower(act.flower);
  ctx.restore();
  let top = -1 + by;
  if (bowA) top = CHIBI_SEAT + (top - CHIBI_SEAT) * Math.cos(bowA);
  return top;
}

// Draw a person (same arguments and results as drawChar): X, Y the origin (the floor under a standing person, the seat under a seated one).
function drawChibi(role, X, Y, o, a) {
  const live = !reduced, t = o.t, U = chibiUnit(), k = o.k;
  const sit = o.pose === 'sit', profile = (o.pose === 'walk' && !o.walk4) || o.side;
  const oy = sit ? CHIBI_SEAT : CHIBI_FLOOR;
  const emo = o.emo !== undefined ? o.emo : (o.laugh && live ? Emotion.HAPPY : o.status === 'waiting' ? Emotion.WAITING : Emotion.NEUTRAL); // no mood given: the old flags
  ctx.save();
  ctx.translate(X, Y);
  ctx.scale((o.flip ? -k : k) * U, k * U);
  ctx.translate(-20, -oy);
  ctx.lineJoin = 'round';
  if (!sit) cE(5, 55, 30, 5, '#000000', 0, 0.2); // the shadow of the design
  const top = profile ? chibiProfile(role, o, emo, live, t) : chibiFrontBack(role, o, emo, live, t);
  ctx.restore();
  a.hx = X;
  a.hy = Y + (top - oy) * U * k;
  a.fy = Y;
  const hw = Math.max(9, 11 * k * sc); // the box of a click on the character: about the body, a few pixels of margin only
  a.hitR = { x: X * sc - hw, y: a.hy * sc - 1, w: hw * 2, h: Math.max(16, (Y - a.hy) * sc + 2) };
}
