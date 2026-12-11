'use strict';

// ---------- characters (screen space, origin = contact point with floor or seat) ----------

function outline() {
  if (inking) { toonInk(); return; }
  if (shading && TOON_SHADING) { toonInk(); return; }
  ctx.lineWidth = 0.9;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(31,42,55,0.3)';
  ctx.stroke();
}

function polyFill(pts, fill) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
  if (shading) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const q of pts) { x0 = Math.min(x0, q[0]); x1 = Math.max(x1, q[0]); y0 = Math.min(y0, q[1]); y1 = Math.max(y1, q[1]); }
    fill = shadeLinear(fill, x0, y0, x1, y1);
  }
  ctx.fillStyle = fill;
  ctx.fill();
  toonInk();
}

// A big head is what makes a person look chibi: the head, its hair and its face are drawn scaled up about the neck, so the body stays as it was.
const HEAD_SCALE = 1.6, HEAD_RISE = 12; // HEAD_RISE: how much higher the top of the head ends up (about 20 units of head above the neck x 0.2)
function headScaled(cx, cy, fn) {
  ctx.save(); ctx.translate(cx, cy); ctx.scale(HEAD_SCALE, HEAD_SCALE); ctx.translate(-cx, -cy);
  fn();
  ctx.restore();
}

function hairShine(hair, cx, cy, r) {
  ctx.globalAlpha = 0.5;
  ctx.strokeStyle = mix(hair, 0.4);
  ctx.lineWidth = 1.1;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.arc(cx, cy, r, Math.PI * 1.15, Math.PI * 1.5); ctx.stroke();
  ctx.globalAlpha = 1;
}

// hair behind the body (front view)
function hairBackFront(role, hy) {
  const hair = role.hair, hs = role.hs;
  if (hs === 'long' || hs === 'wavy') {
    rr(-10.8, hy - 6, 21.6, 28, 9, hair);
    if (hs === 'wavy') { circle(-10.4, hy + 11, 2.7, hair); circle(10.4, hy + 13, 2.7, hair); circle(-9.6, hy + 17, 2.4, hair); }
  } else if (hs === 'bob') {
    rr(-10.8, hy - 6, 21.6, 17, 8, hair);
  } else if (hs === 'pony') {
    ctx.beginPath(); ctx.ellipse(10.8, hy + 5, 3.3, 8.5, 0.25, 0, TAU); ctx.fillStyle = hair; ctx.fill();
  }
}

// The brows and the eyes for a mood (emotion-logic.js). Glasses are drawn after this, so they sit over the eyes.
function drawFace(emo, f, hair, hy, ex, bx, live, ink) {
  const E = Emotion;
  ctx.globalAlpha = 0.55; // blush, as in the design
  for (const sx of [-1, 1]) { ctx.beginPath(); ctx.ellipse(sx * 5.6 + ex, hy + 4.6, 2.3, 1.3, 0, 0, TAU); ctx.fillStyle = '#f9a8a8'; ctx.fill(); }
  ctx.globalAlpha = 1;
  const raised = emo === E.WAITING || emo === E.SURPRISED, by = raised ? -1.8 : emo === E.EXCITED ? -1 : emo === E.HAPPY ? -0.6 : 0;
  ctx.strokeStyle = mix(hair, -0.15); ctx.lineCap = 'round'; ctx.lineWidth = f ? 1 : 1.7;
  ctx.beginPath();
  if (emo === E.FOCUSED) { // flat and a little low
    ctx.moveTo(-6.6 + bx, hy - 2.2); ctx.lineTo(-2.2 + bx, hy - 2.4);
    ctx.moveTo(2.2 + bx, hy - 2.4); ctx.lineTo(6.6 + bx, hy - 2.2);
  } else if (emo === E.SAD) { // inner ends up
    ctx.moveTo(-6.8 + bx, hy - 2); ctx.lineTo(-2.2 + bx, hy - 4);
    ctx.moveTo(2.2 + bx, hy - 4); ctx.lineTo(6.8 + bx, hy - 2);
  } else if (f) {
    ctx.moveTo(-6.6 + bx, hy - 2.6 + by); ctx.quadraticCurveTo(-4.4 + bx, hy - 4.4 + by, -2.2 + bx, hy - 3 + by);
    ctx.moveTo(2.2 + bx, hy - 3 + by); ctx.quadraticCurveTo(4.4 + bx, hy - 4.4 + by, 6.6 + bx, hy - 2.6 + by);
  } else {
    ctx.moveTo(-6.8 + bx, hy - 2.8 + by); ctx.lineTo(-2.2 + bx, hy - 3.7 + by);
    ctx.moveTo(2.2 + bx, hy - 3.7 + by); ctx.lineTo(6.8 + bx, hy - 2.8 + by);
  }
  ctx.stroke();
  if (emo === E.SLEEPY) {
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.moveTo(-6, hy + 1.5); ctx.lineTo(-2, hy + 1.5); ctx.moveTo(2, hy + 1.5); ctx.lineTo(6, hy + 1.5); ctx.stroke();
  } else if (emo === E.HAPPY) {
    ctx.strokeStyle = ink; ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(-3.9 + ex, hy + 1.6, 2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    ctx.beginPath(); ctx.arc(3.9 + ex, hy + 1.6, 2, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
  } else {
    const big = emo === E.EXCITED ? 1.25 : 1;
    for (const sx of [-1, 1]) {
      const x = sx * 3.9 + ex;
      ctx.beginPath(); ctx.ellipse(x, hy + 1.1, (f ? 2.1 : 1.9) * big, (f ? 2.4 : 2.1) * big, 0, 0, TAU); ctx.fillStyle = ink; ctx.fill();
      circle(x + 0.7, hy + 0.3, 0.8 * big, '#ffffff');
      if (big > 1) circle(x - 0.8, hy + 1.9, 0.5, '#ffffff'); // the second highlight
      if (f) { ctx.strokeStyle = ink; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.moveTo(x + sx * 1.8, hy - 0.4); ctx.lineTo(x + sx * 3.3, hy - 1.7); ctx.stroke(); }
    }
  }
}

// The mouth for a mood. Talking (o.speak) opens and closes it for the moods that may talk; the others keep their own mouth.
function drawMouth(emo, f, hy, bx, o, live, t) {
  const E = Emotion, lip = f ? '#d4506b' : '#8a4b3a';
  const talks = emo === E.NEUTRAL || emo === E.FOCUSED || emo === E.HAPPY || emo === E.EXCITED;
  if (emo === E.WAITING || emo === E.SURPRISED) {
    ctx.beginPath(); ctx.ellipse(0, hy + 6.7, 2, emo === E.SURPRISED ? 2.2 : 1.7, 0, 0, TAU); ctx.fillStyle = '#9b2c2c'; ctx.fill();
  } else if (talks && o.speak && live && !(emo === E.HAPPY && o.laugh) && Math.sin(t / 180 + o.seed) > 0.2) {
    ctx.beginPath(); ctx.ellipse(bx, hy + 6.3, 2.2, 1.8, 0, 0, TAU); ctx.fillStyle = f ? '#a8324d' : '#7c2d12'; ctx.fill();
  } else if (emo === E.HAPPY || emo === E.EXCITED) { // wide open smile
    const r = emo === E.EXCITED ? 3.7 : 3.3;
    ctx.beginPath(); ctx.arc(bx, hy + 4.7, r, 0.02 * Math.PI, 0.98 * Math.PI); ctx.closePath(); ctx.fillStyle = '#7c2d12'; ctx.fill();
  } else if (emo === E.SAD) {
    ctx.strokeStyle = lip; ctx.lineWidth = f ? 1.7 : 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(bx, hy + 8.4, 2.8, 1.15 * Math.PI, 1.85 * Math.PI); ctx.stroke();
  } else {
    ctx.strokeStyle = lip; ctx.lineWidth = f ? 1.9 : 1.3; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(bx, hy + 4.4, 3, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
  }
}

// head front: shape, hair, face. hy = head centre.
function headFront(role, hy, o, live, t) {
  const f = role.g === 'f', skin = role.skin, hair = role.hair, hs = role.hs, st = o.status;
  const look = o.look || 0, ex = look * 1.8, ink = '#1f2937';
  rr(-3.2, hy + 6.5, 6.4, 7, 2, mix(skin, -0.12)); // neck
  circle(-8.5, hy + 1.6, 1.8, mix(skin, -0.06)); circle(8.5, hy + 1.6, 1.8, mix(skin, -0.06));
  if (f) { ctx.beginPath(); ctx.ellipse(0, hy + 0.3, 8.2, 9.7, 0, 0, TAU); fillBlob(skin, 0, hy + 0.3, 8.2, 9.7); }
  else rr(-8.7, hy - 9, 17.4, 19, 7.6, skin);
  outline();
  if (role.stubble) {
    ctx.globalAlpha = 0.22;
    ctx.beginPath(); ctx.ellipse(0, hy + 0.5, 8.3, 9.2, 0, 0.12 * Math.PI, 0.88 * Math.PI); ctx.closePath();
    ctx.fillStyle = '#3b2a20'; ctx.fill();
    ctx.globalAlpha = 1;
  }
  // hair cap with hairline (one gradient for all the hair on the head, so overlapping pieces do not show a seam)
  const hg = shading ? shadeLinear(hair, -11, hy - 13, 11, hy + 11) : hair;
  ctx.beginPath();
  ctx.moveTo(-10.4, hy + 0.5);
  ctx.arc(0, hy, 10.4, Math.PI, TAU);
  ctx.lineTo(10.4, hy + 0.5);
  ctx.quadraticCurveTo(7.5, hy - 4.5, hs === 'side' ? 3 : 0, hy - 6.4);
  ctx.quadraticCurveTo(-7.5, hy - 4.5, -10.4, hy + 0.5);
  ctx.closePath();
  ctx.fillStyle = hg; ctx.fill();
  const sweep = () => {
    ctx.beginPath();
    ctx.moveTo(-5, hy - 9.8); ctx.quadraticCurveTo(4, hy - 10, 10, hy - 2); ctx.lineTo(10.2, hy + 0.5);
    ctx.quadraticCurveTo(6, hy - 4, -1, hy - 5.6); ctx.closePath();
    ctx.fillStyle = hg; ctx.fill();
  };
  if (hs === 'side') {
    sweep();
    ctx.strokeStyle = mix(hair, 0.4); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(-4, hy - 10); ctx.lineTo(-2.6, hy - 6.8); ctx.stroke();
  } else if (hs === 'quiff') {
    ctx.beginPath(); ctx.ellipse(2, hy - 10.8, 7, 3.8, -0.15, 0, TAU); ctx.fillStyle = hg; ctx.fill();
  } else if (hs === 'undercut') {
    ctx.beginPath(); ctx.ellipse(0, hy - 9.2, 8.4, 4.2, 0, 0, TAU); ctx.fillStyle = hg; ctx.fill();
    rr(-10.4, hy - 3, 3, 7, 1.5, mix(hair, 0.25)); rr(7.4, hy - 3, 3, 7, 1.5, mix(hair, 0.25));
  } else if (hs === 'wave') {
    circle(-4.6, hy - 7, 2.7, hair); circle(0.6, hy - 7.8, 2.9, hair); circle(5.6, hy - 6.2, 2.5, hair);
  } else if (hs === 'long' || hs === 'wavy') {
    rr(-10.8, hy - 5.5, 4.6, 17, 2.3, hair); rr(6.2, hy - 5.5, 4.6, 17, 2.3, hair);
    if (hs === 'wavy') { circle(-8.6, hy + 11.5, 2.5, hair); circle(8.6, hy + 11.5, 2.5, hair); }
    ctx.strokeStyle = mix(hair, 0.35); ctx.lineWidth = 0.8; ctx.beginPath(); ctx.moveTo(0, hy - 10); ctx.lineTo(0, hy - 6.4); ctx.stroke();
  } else if (hs === 'bob') {
    rr(-11, hy - 5.5, 5, 13.5, 3, hair); rr(6, hy - 5.5, 5, 13.5, 3, hair);
    sweep();
  } else if (hs === 'pony') {
    circle(8.8, hy - 3.4, 1.7, role.color);
  } else if (hs === 'bun') {
    circle(0, hy - 12.2, 4.4, hair);
    ctx.globalAlpha = 0.5; circle(-1, hy - 13.4, 1.5, mix(hair, 0.45)); ctx.globalAlpha = 1;
  }
  hairShine(hair, 0, hy, 8.2);
  const bx = ex * 0.5;
  const emo = o.emo !== undefined ? o.emo : (o.laugh && live ? Emotion.HAPPY : st === 'waiting' ? Emotion.WAITING : Emotion.NEUTRAL); // no mood given: the old flags
  drawFace(emo, f, hair, hy, ex, bx, live, ink);
  if (role.glasses) {
    ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 1.1;
    rr(-7.6 + ex, hy - 1.5, 6.8, 5.2, 2); ctx.stroke();
    rr(0.8 + ex, hy - 1.5, 6.8, 5.2, 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-0.8 + ex, hy + 0.8); ctx.lineTo(0.8 + ex, hy + 0.8); ctx.stroke();
  }
  // nose, blush
  ctx.strokeStyle = mix(skin, -0.25); ctx.lineWidth = 0.9;
  ctx.beginPath(); ctx.moveTo(0.3, hy + 2.6); ctx.lineTo(0.9, hy + 4.4); ctx.lineTo(-0.2, hy + 4.6); ctx.stroke();
  if (f) { circle(-5.8 + bx, hy + 4.8, 2, 'rgba(240,100,125,0.28)'); circle(5.8 + bx, hy + 4.8, 2, 'rgba(240,100,125,0.28)'); }
  // mouth
  drawMouth(emo, f, hy, bx, o, live, t);
  if (st === 'working') {
    ctx.globalAlpha = 0.14 + (live ? 0.07 * Math.sin(t / 120) : 0);
    ctx.beginPath(); ctx.ellipse(0, hy + 0.3, 8.4, 9.7, 0, 0, TAU); ctx.fillStyle = STATUS_COLOR.working; ctx.fill();
    ctx.globalAlpha = 1;
  }
}

// head seen from behind: hair covers everything
function headBack(role, hy) {
  const f = role.g === 'f', hair = role.hair, hs = role.hs;
  const hgB = shading ? shadeLinear(hair, -10, hy - 13, 10, hy + 11) : hair;
  rr(-3.2, hy + 6.5, 6.4, 7, 2, mix(role.skin, -0.12));
  circle(-8.5, hy + 1.6, 1.8, role.skin); circle(8.5, hy + 1.6, 1.8, role.skin);
  if (f) { ctx.beginPath(); ctx.ellipse(0, hy + 0.3, 8.8, 9.9, 0, 0, TAU); ctx.fillStyle = hgB; ctx.fill(); }
  else rr(-9, hy - 9.4, 18, 19.4, 8, hgB);
  if (hs === 'undercut') { rr(-9, hy + 1, 18, 8, 4, mix(hair, 0.25)); ctx.beginPath(); ctx.ellipse(0, hy - 6.5, 8.6, 4.6, 0, 0, TAU); ctx.fillStyle = hgB; ctx.fill(); }
  else if (hs === 'quiff') { ctx.beginPath(); ctx.ellipse(1.5, hy - 10.4, 7, 3.4, 0, 0, TAU); ctx.fillStyle = hgB; ctx.fill(); }
  else if (hs === 'wave') { circle(-4.6, hy - 9, 2.6, hair); circle(0.6, hy - 9.8, 2.8, hair); circle(5.6, hy - 8.4, 2.4, hair); }
  else if (hs === 'bun') { circle(0, hy - 11.8, 4.4, hair); }
  else if (hs === 'pony') { ctx.beginPath(); ctx.ellipse(0, hy + 11, 3.4, 9, 0, 0, TAU); ctx.fillStyle = hgB; ctx.fill(); circle(0, hy + 2.5, 1.8, role.color); }
  hairShine(hair, 0, hy, 8.4);
}

// long hair falling over the back when seen from behind (drawn after the torso)
function hairOverBack(role, hy) {
  const hs = role.hs, hair = role.hair;
  if (hs === 'long' || hs === 'wavy') {
    rr(-10.8, hy - 6, 21.6, 28, 9, hair);
    if (hs === 'wavy') { circle(-8.4, hy + 21, 2.6, hair); circle(8.4, hy + 21, 2.6, hair); }
    hairShine(hair, 0, hy + 4, 8.4);
  } else if (hs === 'bob') {
    rr(-10.8, hy - 6, 21.6, 17, 8, hair);
  }
}

function torsoFront(role, tt) {
  const f = role.g === 'f', col = role.color, dk = mix(col, -0.3), oc = role.outfit;
  if (f) {
    ctx.beginPath();
    ctx.moveTo(-10.5, tt + 4); ctx.quadraticCurveTo(-10.9, tt, -7, tt); ctx.lineTo(7, tt); ctx.quadraticCurveTo(10.9, tt, 10.5, tt + 4);
    ctx.lineTo(8.7, tt + 21); ctx.lineTo(-8.7, tt + 21); ctx.closePath();
    fillLin(col, -11, tt, 11, tt + 21);
  } else {
    rr(-11, tt, 22, 21, 6, col);
  }
  outline();
  if (oc === 'tie') {
    polyFill([[-5.2, tt - 0.5], [0, tt + 6.8], [5.2, tt - 0.5]], '#f8fafc');
    polyFill([[-1.6, tt + 3.2], [1.6, tt + 3.2], [2.2, tt + 13], [0, tt + 15.4], [-2.2, tt + 13]], mix(col, -0.5));
  } else if (oc === 'polo') {
    rr(-5.6, tt - 1, 5.2, 3.6, 1.2, mix(col, 0.3)); rr(0.4, tt - 1, 5.2, 3.6, 1.2, mix(col, 0.3));
    ctx.strokeStyle = dk; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, tt + 2), ctx.lineTo(0, tt + 9); ctx.stroke();
    circle(0, tt + 4.5, 0.7, dk); circle(0, tt + 7.2, 0.7, dk);
  } else if (oc === 'blazer') {
    polyFill([[-4.4, tt], [4.4, tt], [0, tt + 9.5]], f ? mix(role.skin, -0.02) : '#f8fafc');
    if (f) polyFill([[-3, tt + 4], [3, tt + 4], [0, tt + 9.5]], '#f8fafc');
    polyFill([[-4.6, tt], [0, tt + 9.5], [-4.8, tt + 15.5], [-8.2, tt + 3.6]], dk);
    polyFill([[4.6, tt], [0, tt + 9.5], [4.8, tt + 15.5], [8.2, tt + 3.6]], dk);
    circle(0, tt + 14, 0.8, '#f8fafc');
  } else if (oc === 'blouse') {
    ctx.beginPath(); ctx.ellipse(0, tt + 0.4, 4.6, 3.8, 0, 0, Math.PI); ctx.fillStyle = role.skin; ctx.fill();
    ctx.strokeStyle = mix(col, 0.35); ctx.lineWidth = 1; ctx.beginPath(); ctx.ellipse(0, tt + 0.4, 4.6, 3.8, 0, 0, Math.PI); ctx.stroke();
  } else if (oc === 'dress') {
    ctx.beginPath(); ctx.ellipse(0, tt + 0.4, 5.2, 4.4, 0, 0, Math.PI); ctx.fillStyle = role.skin; ctx.fill();
    rr(-9, tt + 13, 18, 2.6, 1, dk);
  }
}

function drawChar(role, X, Y, o, a) {
  if (typeof PIXEL_SPRITES !== 'undefined' && PIXEL_SPRITES && CHIBI_LOOK && !o.bake && drawCharSprite(role, X, Y, o, a)) return; // a baked pixel sprite (sprites.js)
  const k = o.k, t = o.t, live = !reduced, skin = role.skin, hair = role.hair, col = role.color;
  const f = role.g === 'f';
  const pants = f ? (role.outfit === 'blazer' ? '#4b5563' : mix(skin, -0.04)) : (role.pants || '#374151');
  // the far leg is a little darker. It is made from the base colour: mix() takes a #hex, and `pants` of a woman is already an rgb() string (that made the far leg black)
  const farPants = f ? (role.outfit === 'blazer' ? mix('#4b5563', -0.15) : mix(skin, -0.16)) : '#2b3441';
  const skirt = mix(col, -0.28), shoe = f ? '#3f1d2b' : '#1f2937';
  const armW = f ? 4.2 : 5;
  // the walk is in four steps (stand, step, stand, step), like the sprites it imitates, not a smooth swing
  const ph = CHIBI_LOOK ? Math.round(o.ph / (Math.PI / 2)) * (Math.PI / 2) : o.ph;
  let top;
  ctx.save();
  ctx.translate(X, Y);
  ctx.scale(o.flip ? -k : k, k);
  if ((o.pose === 'walk' && !o.walk4) || o.side) {
    // profile view: walking, or standing still while talking face to face
    const still = o.pose !== 'walk';
    const sw = still ? 0 : Math.sin(ph), cw = still ? 0 : Math.cos(ph), sp = still ? 3 : 0;
    const lb = o.laugh && live ? Math.sin(t / 55) * 1.2 : 0;
    // sitting (at a desk or on the sofa) seen from the side: the hips are at the seat, the thighs go forward, the shins go down
    const seated = o.pose === 'sit';
    const bob = seated ? lb + (live ? Math.sin(t / 650 + o.seed) * 0.9 : 0) : -Math.abs(cw) * 2.4 + lb + (still && live ? Math.sin(t / 700 + o.seed) * 0.6 : 0);
    const hip = (seated ? -2 : -13) + bob, sh = (seated ? -20 : -30) + bob, hs = role.hs;
    // a seated leg: thigh forward to the knee at x = kx, shin down, shoe (col = thigh colour, shin = shin colour)
    const seatedLeg = (kx, thigh, shin) => {
      limb(0, hip, kx, hip, 6, thigh);
      limb(kx, hip, kx, hip + 12, 5.6, shin);
      circle(kx + 1.6, hip + 14, 3.2, shoe);
    };
    const nfx = sw * 7 + sp, nfy = -Math.max(0, cw) * 3.5, ffx = -sw * 7 - sp, ffy = -Math.max(0, -cw) * 3.5;
    const hyc = sh - 13; // standing: -43 + bob
    // a bow (o.bow 0..2): the body above the hip leans forward about the hip, the legs stay
    const bowA = o.pose === 'walk' ? 0 : (o.bow || 0) * 0.2;
    const leanOn = () => { if (bowA) { ctx.save(); ctx.translate(0, hip); ctx.rotate(bowA); ctx.translate(0, -hip); } };
    const leanOff = () => { if (bowA) ctx.restore(); };
    if (!seated && !o.bake) groundBlob(0, 1, 11, 4);
    leanOn();
    limb(0, sh, sw * 6, sh + 11, armW, mix(col, -0.3));
    circle(sw * 6, sh + 11.5, 2.6, skin);
    leanOff();
    if (seated) seatedLeg(13, f ? mix(col, -0.4) : '#2b3441', farPants); // the far leg
    else {
      limb(0, hip, ffx, ffy, 6, farPants);
      circle(ffx + 1.5, ffy, 3.2, shoe);
    }
    // hair behind the head
    leanOn();
    ctx.save(); ctx.translate(1.5, hyc + 9); ctx.scale(HEAD_SCALE, HEAD_SCALE); ctx.translate(-1.5, -(hyc + 9));
    if (f) {
      if (hs === 'long' || hs === 'wavy') { rr(-11.5, hyc - 9, 13, 27, 6, hair); if (hs === 'wavy') { circle(-10, hyc + 16, 2.6, hair); circle(-5, hyc + 18, 2.4, hair); } }
      else if (hs === 'bob') rr(-11.5, hyc - 9, 13, 17, 6, hair);
      else if (hs === 'pony') {
        const swing = still ? 0 : sw * 2;
        ctx.beginPath(); ctx.ellipse(-11 + swing, hyc + 1, 3.3, 8.4, 0.35 + sw * 0.15, 0, TAU); ctx.fillStyle = hair; ctx.fill();
      } else if (hs === 'bun') circle(-5, hyc - 9.6, 4.4, hair);
    } else {
      rr(-9.5, hyc - 7, 6, 10, 3, hair);
    }
    ctx.restore();
    torsoSide: {
      rr(-7, sh - 3, 14, 21, 6, col);
      outline();
      const tt = sh - 3;
      if (role.outfit === 'tie') polyFill([[5, tt + 3], [7, tt + 3.5], [6.6, tt + 14], [5.2, tt + 15]], mix(col, -0.5));
      else if (role.outfit === 'blazer') polyFill([[3.2, tt], [7, tt + 2], [7, tt + 17], [4.4, tt + 12]], mix(col, -0.3));
      else if (role.outfit === 'polo') rr(2.4, tt - 1, 5, 3.2, 1.2, mix(col, 0.3));
      else if (role.outfit === 'dress') rr(-7, tt + 13, 14, 2.4, 1, mix(col, -0.3));
    }
    leanOff();
    const nearLeg = () => { limb(0, hip, nfx, nfy, 6, pants); circle(nfx + 1.5, nfy, 3.2, shoe); };
    if (f && !seated) nearLeg(); // a skirt hangs over the legs: they come out from under the hem (the other characters draw the near leg last, in front)
    if (f && seated) polyFill([[-7.2, hip - 3], [7.2, hip - 3], [12.5, hip + 0.5], [12.5, hip + 4.5], [-7.2, hip + 4.5]], skirt); // the skirt over the thighs
    else if (f) polyFill([[-7.2, hip - 2], [7.2, hip - 2], [9.2, hip + 7], [-9.2, hip + 7]], skirt);
    // neck and head (bigger, see HEAD_SCALE)
    leanOn();
    ctx.save(); ctx.translate(1.5, hyc + 9); ctx.scale(HEAD_SCALE, HEAD_SCALE); ctx.translate(-1.5, -(hyc + 9));
    rr(-2, hyc + 7, 5, 6, 2, mix(skin, -0.12));
    ctx.beginPath(); ctx.ellipse(1.5, hyc, 8.6, 9.7, 0, 0, TAU); fillBlob(skin, 1.5, hyc, 8.6, 9.7); outline();
    circle(10.1, hyc + 1.6, 1.5, skin);
    circle(0.4, hyc + 0.8, 1.6, mix(skin, -0.12));
    if (role.stubble) {
      ctx.globalAlpha = 0.22; ctx.beginPath(); ctx.ellipse(1.5, hyc + 0.5, 8.6, 9.3, 0, 0.1 * Math.PI, 0.75 * Math.PI); ctx.closePath(); ctx.fillStyle = '#3b2a20'; ctx.fill(); ctx.globalAlpha = 1;
    }
    // hair on top
    ctx.beginPath(); ctx.moveTo(-8.4, hyc + 0.5); ctx.arc(1.5, hyc - 1.5, 10.2, Math.PI * 0.97, TAU); ctx.lineTo(11.4, hyc - 2); ctx.quadraticCurveTo(7, hyc - 5.4, 2, hyc - 4.8); ctx.quadraticCurveTo(-3, hyc - 3, -4.5, hyc + 1.5); ctx.closePath();
    ctx.fillStyle = shading ? shadeLinear(hair, -9, hyc - 13, 12, hyc + 9) : hair; ctx.fill(); if (inking) toonInk(); // the pieces that follow reuse this fill
    if (hs === 'quiff') { ctx.beginPath(); ctx.ellipse(6.6, hyc - 10.6, 5.2, 3, -0.3, 0, TAU); ctx.fill(); }
    else if (hs === 'undercut') { ctx.beginPath(); ctx.ellipse(2.6, hyc - 9.6, 7, 3.2, 0, 0, TAU); ctx.fill(); }
    else if (hs === 'wave') { circle(6.2, hyc - 6.8, 2.5, hair); circle(2, hyc - 9, 2.7, hair); }
    else if (hs === 'side') { ctx.beginPath(); ctx.ellipse(7, hyc - 7.2, 4.4, 2.3, -0.3, 0, TAU); ctx.fill(); }
    else if (f && hs !== 'bun' && hs !== 'pony') { rr(-5.4, hyc - 5.5, 6, 13, 3, hair); ctx.beginPath(); ctx.ellipse(6.4, hyc - 7, 4.4, 2.2, -0.25, 0, TAU); ctx.fill(); }
    else if (f) { rr(-5.4, hyc - 5.5, 5, 8, 2.5, hair); ctx.beginPath(); ctx.ellipse(6.4, hyc - 7, 4.2, 2.1, -0.25, 0, TAU); ctx.fill(); }
    hairShine(hair, 1.5, hyc - 1.5, 8.4);
    // face
    const ey = hyc + 0.2;
    ctx.strokeStyle = mix(hair, -0.15); ctx.lineWidth = f ? 1 : 1.6; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(3.8, ey - 3.2); ctx.lineTo(8, ey - 3); ctx.stroke();
    if (o.laugh && live) {
      ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 1.4;
      ctx.beginPath(); ctx.arc(6.2, ey + 0.4, 1.9, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
    } else {
      ctx.beginPath(); ctx.ellipse(6.2, ey, f ? 1.6 : 1.5, f ? 2.1 : 1.9, 0, 0, TAU); ctx.fillStyle = '#1f2937'; ctx.fill();
      circle(6.7, ey - 0.7, 0.7, '#ffffff');
      if (f) { ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(7.6, ey - 1.4); ctx.lineTo(9, ey - 2.6); ctx.stroke(); }
    }
    if (f) circle(5.2, ey + 4.2, 1.9, 'rgba(240,100,125,0.28)');
    if (role.glasses) { ctx.strokeStyle = '#1f2937'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(6.4, ey + 0.2, 3, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.moveTo(3.4, ey); ctx.lineTo(-0.5, ey - 0.4); ctx.stroke(); }
    if ((o.speak || o.laugh) && live && Math.sin(t / 180 + o.seed) > 0.1) {
      ctx.beginPath(); ctx.ellipse(8.4, ey + 5.6, 1.6, 1.5, 0, 0, TAU); ctx.fillStyle = f ? '#a8324d' : '#7c2d12'; ctx.fill();
    } else {
      ctx.strokeStyle = f ? '#d4506b' : '#8a4b3a'; ctx.lineWidth = f ? 1.6 : 1.2; ctx.beginPath(); ctx.arc(7.2, ey + 4.4, 2, 0.2 * Math.PI, 0.8 * Math.PI); ctx.stroke();
    }
    ctx.restore();
    leanOff();
    // legs (near), then arm
    if (seated) seatedLeg(10.5, f ? skirt : pants, pants); // the near leg
    else if (!f) nearLeg();
    let nx = -sw * 6, ny = sh + 11;
    if (seated) { nx = 9; ny = hip - 7 + (o.anim === 'type' && live && Math.floor(t / 140 + o.seed) % 2 ? 1.5 : 0); } // the hand on the desk, typing
    if (still && o.speak && live) { const g = Math.sin(t / 230 + o.seed) * 3; nx = 7 + g; ny = sh + 6 - Math.abs(g); }
    leanOn();
    limb(0, sh, nx, ny, armW, col);
    circle(nx, ny + 0.5, 2.6, skin);
    leanOff();
    top = sh - 24 - HEAD_RISE;
    if (bowA) top = hip + (top - hip) * Math.cos(bowA); // the head is lower when he bows
  } else {
    const sit = o.pose === 'sit', back = o.face === 'back', wk = o.pose === 'walk'; // wk: walking toward or away from the viewer
    const wsw = wk ? Math.sin(ph) : 0, wbob = wk ? Math.abs(Math.cos(ph)) * 2.2 : 0;
    const lb = o.laugh && live ? Math.sin(t / 55) * 1.3 : 0;
    const nod = o.nod && live ? Math.max(0, Math.sin(t / 150)) * 1.6 : 0;
    const br = (live ? Math.sin(t / 650 + o.seed) * 0.9 : 0) + lb;
    const b = sit ? 0 : -13;
    const tt = b - 22 + br - wbob, hy = b - 32 + br + nod - wbob;
    if (!sit) {
      if (!o.bake) groundBlob(0, 1, 12, 4.5);
    }
    const thigh = f ? skirt : pants;
    if (sit) {
      rr(-10, -3, 8, 8, 3, thigh); rr(2, -3, 8, 8, 3, thigh);
      rr(-10, 4, 7, 8, 3, pants); rr(3, 4, 7, 8, 3, pants);
      rr(-11, 11, 9, 3.5, 1.7, shoe); rr(2, 11, 9, 3.5, 1.7, shoe);
    } else {
      const lL = Math.max(0, wsw) * 3.5, lR = Math.max(0, -wsw) * 3.5; // the foot that steps is lifted
      rr(-9, -13, 7, 11 - lL, 3, pants); rr(2, -13, 7, 11 - lR, 3, pants);
      rr(-10, -3 - lL, 9, 3.5, 1.7, shoe); rr(1, -3 - lR, 9, 3.5, 1.7, shoe);
      if (f) polyFill([[-9.6, b - 4], [9.6, b - 4], [11.8, b + 6], [-11.8, b + 6]], skirt);
    }
    if (o.speak && o.look) ctx.translate(o.look * 1.6, 0); // speaker leans toward the listener
    // a bow (o.bow 0..2): seen from the front or the back the body above the hip is foreshortened and the head dips; the legs stay
    const bow = o.pose === 'walk' ? 0 : (o.bow || 0), bowY = sit ? -2 : b, bowS = 1 - 0.13 * bow;
    if (bow) { ctx.save(); ctx.translate(0, bowY); ctx.scale(1 + 0.04 * bow, bowS); ctx.translate(0, -bowY); }
    if (!back) headScaled(0, hy + 9, () => hairBackFront(role, hy));
    torsoFront(role, tt);
    // arms
    let lh = sit ? [-12, -6] : [-14, b - 3 + wsw * 3], rh = sit ? [12, -6] : [14, b - 3 - wsw * 3], mug = null, sip = 0;
    if (o.anim === 'type') {
      const ty = live ? Math.floor(t / 140 + o.seed) % 2 : 0;
      lh = [-8, -8 + (ty ? 1.5 : 0)]; rh = [8, -8 + (ty ? 0 : 1.5)];
    } else if (o.anim === 'coffee') {
      const c = live ? (t / 1000 + o.seed) % 12 : 9;
      if (c < 2.4) {
        rh = [10, tt + 3 + (live ? Math.sin(t / 120) * 0.8 : 0)]; // pressing the machine button
      } else {
        sip = (c > 5 && c < 7) ? Math.sin((c - 5) / 2 * Math.PI) : 0;
        rh = [9 - 3 * sip, tt + 16 - 13 * sip];
        mug = rh;
      }
    } else if (o.anim === 'stretch') {
      const c = live ? (t / 1000 + o.seed * 1.3) % 12 : 99;
      const u = c < 1.8 ? Math.sin(c / 1.8 * Math.PI) : 0;
      lh = [-14 + 5 * u, b - 3 + (tt - 17 - (b - 3)) * u];
      rh = [14 - 5 * u, lh[1]];
    } else if (o.anim === 'chat') {
      const g = live ? Math.sin(t / 260 + o.seed) * 3 : 0;
      rh = [14 + g, tt + 13 - Math.abs(g)];
    } else if (o.anim === 'watch') { // on the sofa in front of the TV, a controller in both hands, now and then a cheer with the arms up
      lh = [-7, -8]; rh = [7, -8];
      const c = live ? (t / 1000 + o.seed * 1.7) % 14 : 99, u = c < 1.2 ? Math.sin(c / 1.2 * Math.PI) : 0;
      if (u > 0) { lh = [-13, -8 + (tt - 14 + 8) * u]; rh = [13, lh[1]]; }
    } else if (o.anim === 'game') { // at the arcade machine: both hands on the controls, working them
      const j = live ? Math.sin(t / 95 + o.seed) * 1.4 : 0, k2 = live ? Math.sin(t / 130 + o.seed * 2) * 1.2 : 0;
      lh = [-7 + k2, tt + 14 + j]; rh = [7 - j, tt + 14 + k2];
    }
    limb(-11, tt + 5, lh[0], lh[1], armW, col); circle(lh[0], lh[1], 2.8, skin);
    limb(11, tt + 5, rh[0], rh[1], armW, col); circle(rh[0], rh[1], 2.8, skin);
    if (mug) {
      rr(mug[0] - 3.5, mug[1] - 8, 7, 8, 2, '#ffffff');
      rr(mug[0] - 3.5, mug[1] - 8, 7, 2.5, 1, '#6b4a35');
      if (live && !sip) {
        ctx.strokeStyle = 'rgba(100,116,139,0.55)'; ctx.lineWidth = 1.2; ctx.lineCap = 'round';
        for (let i = 0; i < 2; i++) {
          const ph = (t / 900 + i * 0.5 + o.seed) % 1;
          ctx.globalAlpha = 1 - ph;
          ctx.beginPath(); ctx.moveTo(mug[0] - 1.5 + i * 3, mug[1] - 10 - ph * 8); ctx.lineTo(mug[0] - 0.5 + i * 3, mug[1] - 13 - ph * 8); ctx.stroke();
        }
        ctx.globalAlpha = 1;
      }
    }
    if (bow) ctx.translate(0, 2.5 * bow); // the head dips on top of the foreshortening
    headScaled(0, hy + 9, () => { if (back) { headBack(role, hy); hairOverBack(role, hy); } else headFront(role, hy, o, live, t); });
    if (bow) ctx.restore();
    top = hy - 11 - HEAD_RISE;
    if (bow) top = bowY + (top - bowY) * bowS + 2.5 * bow;
  }
  ctx.restore();
  a.hx = X;
  a.hy = Y + top * k;
  a.fy = Y;
  const hw = Math.max(9, 11 * k * sc); // the box of a click on the character: about the body, a few pixels of margin only
  a.hitR = { x: X * sc - hw, y: a.hy * sc - 1, w: hw * 2, h: Math.max(16, (Y - a.hy) * sc + 2) };
}
