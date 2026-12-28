'use strict';

// ---------- floorplan geometry ----------

function runs(a0, a1, gaps) {
  const g = gaps.slice().sort((p, q) => p[0] - q[0]);
  const out = [];
  let cur = a0;
  for (const [s, e] of g) {
    if (s > cur) out.push([cur, Math.min(s, a1)]);
    cur = Math.max(cur, e);
  }
  if (cur < a1) out.push([cur, a1]);
  return out.filter((r) => r[1] - r[0] > 1);
}
const gapsFor = (z, side) => z.doors.filter((d) => d.side === side).map((d) => [d.c - d.len / 2, d.c + d.len / 2]);

// Doors: stacked layouts get a gutter door at the top and the bottom; the wide floor plan passes its own list ({ side, c, len }, c = world
// position along the wall), see buildLayout.
function resolveDoors(z, stacked, specs) {
  const src = stacked
    ? [{ side: 'top', c: z.x + GX_OFF, len: 30 }, { side: 'bottom', c: z.x + GX_OFF, len: 30 }]
    : (specs || []).map((d) => ({ side: d.side, c: d.c, len: d.len }));
  z.doors = src.map((d) => {
    const horiz = d.side === 'top' || d.side === 'bottom';
    d.x = horiz ? d.c : (d.side === 'left' ? z.x : z.x + z.w);
    d.y = horiz ? (d.side === 'top' ? z.y : z.y + z.h) : d.c;
    const out = stacked ? 5 : 10, inn = 16;
    d.outX = d.x; d.outY = d.y; d.inX = d.x; d.inY = d.y;
    if (d.side === 'top') { d.outY = d.y - out; d.inY = d.y + inn; }
    else if (d.side === 'bottom') { d.outY = d.y + out; d.inY = d.y - inn; }
    else if (d.side === 'left') { d.outX = d.x - 8; d.inX = d.x + inn; }
    else { d.outX = d.x + 8; d.inX = d.x - inn; }
    return d;
  });
}

function loungeGeom(z, stacked) {
  const X = z.x, Y = z.y, w = z.w, h = z.h - LBL; // furniture area; the bottom strip is the floor label
  // stacked: the old small lounge. Wide: the big room of the floor plan, sofa and rug on the left, pantry counter on the right, table on the rug.
  const tw = 130, th = 58, tx = stacked ? X + (w - tw) / 2 : X + 250, ty = stacked ? Y + h - th - 34 : Y + 240;
  const g = { z, wide: !stacked, sx: stacked ? X : X + 100 };
  if (!stacked) return loungeWide(g);
  g.table = { x0: tx, y0: ty, x1: tx + tw, y1: ty + th };
  g.seats = [[tx + 30, ty - 14], [tx + tw - 30, ty - 14], [tx + 30, ty + th + 14], [tx + tw - 30, ty + th + 14]];
  g.plants = [[X + 26, Y + h - 24], [X + w - 26, Y + h - 24]];
  g.counterX = stacked ? X + w - 128 : X + w - 200;
  g.door = z.doors.find((d) => d.side === 'bottom');
  g.hub = { x: stacked ? X + GX_OFF : X + 150, y: Y + 112 }; // the wide hub is left of the table, so the straight way to its far seats stays clear
  const sofa = [71, 121, 171].map((dx) => [g.sx + dx, Y + 66]);
  const S = (type, x, y, zz, face, anim, via, side, flipFace) => ({ type, x, y, z: zz, face: face || 'front', anim: anim || null, via: via || null, side: !!side, flipFace: !!flipFace });
  g.slots = [
    S('sofa', sofa[0][0], sofa[0][1], SEAT, 'front', 'chat'),
    S('coffee', g.counterX + 28, Y + 92, 0, 'front', 'coffee'),
    S('table', g.seats[0][0], g.seats[0][1], SEAT, 'front', 'chat'),
    S('sofa', sofa[1][0], sofa[1][1], SEAT, 'front', 'chat'),
    S('table', g.seats[1][0], g.seats[1][1], SEAT, 'front', 'chat'),
    S('plant', X + 54, Y + h - 46, 0, 'front', 'stretch'),
    S('coffee', g.counterX + 74, Y + 92, 0, 'front', 'coffee'),
    S('sofa', sofa[2][0], sofa[2][1], SEAT, 'front', 'chat'),
    S('table', g.seats[2][0], g.seats[2][1], SEAT, 'back', 'chat', [tx - 18, g.seats[2][1]]),
    S('floor', X + w * 0.5 - 34, Y + 102, 0, 'front', 'chat', null, true, false),
    S('plant', X + w - 54, Y + h - 46, 0, 'front', 'stretch', [[X + w - 50, Y + 112], [X + w - 50, Y + h - 46]]),
    S('table', g.seats[3][0], g.seats[3][1], SEAT, 'back', 'chat', [tx - 18, g.seats[3][1]]),
    S('floor', X + w * 0.5 + 34, Y + 102, 0, 'front', 'chat', null, true, true),
  ];
  if (!stacked) {
    // The TV corner and the game corner of the wide lounge: two seats on a sofa in front of a TV, and two arcade machines with a place to stand at each.
    // The way to them is round the furniture (a list of way points: out along the hub row, down beside it, and for the sofa along the gap between the TV and the sofa).
    const row = Y + 112, tvX = X + 470, cabY = Y + 270, couchY = Y + 340;
    g.tv = { cab: [tvX, cabY, tvX + 100, cabY + 20], couch: [tvX, couchY, tvX + 100, couchY + 40], seats: [[tvX + 25, couchY + 15], [tvX + 75, couchY + 15]] };
    g.arcade = [[X + 640, Y + 190, X + 685, Y + 222], [X + 700, Y + 190, X + 745, Y + 222]];
    g.firstPlay = g.slots.length; // the slots from here on: 2 TV seats, then 2 arcade places
    g.slots.push(
      S('tv', g.tv.seats[0][0], g.tv.seats[0][1], SEAT, 'back', 'watch', [[tvX - 60, row], [tvX - 60, couchY - 25], [g.tv.seats[0][0], couchY - 25]]),
      S('tv', g.tv.seats[1][0], g.tv.seats[1][1], SEAT, 'back', 'watch', [[tvX + 140, row], [tvX + 140, couchY - 25], [g.tv.seats[1][0], couchY - 25]]),
      S('game', X + 662, Y + 250, 0, 'back', 'game', [[X + 612, row], [X + 612, Y + 250]]),
      S('game', X + 722, Y + 250, 0, 'back', 'game', [[X + 775, row], [X + 775, Y + 250]]),
    );
  }
  return g;
}

// The big lounge of the floor plan, as the design: a purple sofa against the back wall (top left), the TV with its own sofa and two arcade
// machines (top right), a rug in the middle, the pantry counter with the coffee machine and the fridge along the front (bottom left).
// The hub row runs across the room at the height of its two doors (from Quality & Security and into the Lobby). Positions are design px
// of the lounge times 1.5 across and 1.56 down (the floor plan's scale).
function loungeWide(g) {
  const z = g.z, X = z.x, Y = z.y, row = Y + 281;
  const S = (type, x, y, zz, face, anim, via, side, flipFace) => ({ type, x: X + x, y: Y + y, z: zz, face, anim, via: via || null, side: !!side, flipFace: !!flipFace });
  g.hub = { x: X + 150, y: row };
  g.plants = []; g.seats = [];
  g.sofa = { back: [X + 39, Y + 25, X + 263, Y + 47], cushions: [[42, 112], [115, 185], [189, 259]].map(([a, b]) => [X + a, Y + 47, X + b, Y + 97]) };
  g.rug = [X + 54, Y + 234, X + 398, Y + 422];
  g.arena = { me: [X + 96, Y + 336], foe: [X + 356, Y + 336] }; // the two duel places on the rug (the four chat slots on it stay where they were)
  g.pantry = { counter: [X + 39, Y + 487, X + 488, Y + 547], machine: [X + 69, Y + 466, X + 108, Y + 500], fridge: [X + 428, Y + 453, X + 479, Y + 547] };
  const tvVia = (x) => [[X + 425, row], [X + 425, Y + 90], [X + x, Y + 90]], gameVia = [[X + 640, row], [X + 640, Y + 130]];
  g.tv = { screen: [X + 458, Y + 28, X + 602, Y + 44], couch: [X + 446, Y + 119, X + 614, Y + 166], seats: [[X + 452, Y + 125, X + 527, Y + 159], [X + 533, Y + 125, X + 608, Y + 159]] };
  g.arcade = [[X + 656, Y + 80, X + 710, Y + 112], [X + 725, Y + 80, X + 779, Y + 112]];
  g.slots = [
    S('sofa', 77, 72, SEAT, 'front', 'chat'),
    S('coffee', 150, 462, 0, 'front', 'coffee'),
    S('rug', 150, 300, 0, 'front', 'chat'),
    S('sofa', 150, 72, SEAT, 'front', 'chat'),
    S('rug', 280, 300, 0, 'front', 'chat'),
    S('plant', 560, 470, 0, 'front', 'stretch'),
    S('coffee', 240, 462, 0, 'front', 'coffee'),
    S('sofa', 224, 72, SEAT, 'front', 'chat'),
    S('rug', 150, 380, 0, 'back', 'chat'),
    S('floor', 560, 330, 0, 'front', 'chat', null, true, false),
    S('plant', 700, 470, 0, 'front', 'stretch'),
    S('rug', 280, 380, 0, 'back', 'chat'),
    S('floor', 628, 330, 0, 'front', 'chat', null, true, true),
  ];
  g.firstPlay = g.slots.length; // the slots from here on: 2 TV seats, then 2 arcade places
  g.slots.push(
    S('tv', 490, 142, SEAT, 'back', 'watch', tvVia(490)),
    S('tv', 571, 142, SEAT, 'back', 'watch', tvVia(571)),
    S('game', 683, 130, 0, 'back', 'game', gameVia),
    S('game', 752, 130, 0, 'back', 'game', gameVia),
  );
  return g;
}

// Floor lettering: the room name lies on the floor, using the floor's own affine basis.
// Door gaps of the wall that faces the viewer at the front of a room, as intervals along the view's x axis.
function frontGaps(z) {
  const side = ['bottom', 'top', 'left', 'right'].find((s) => wallRole(s) === 'S');
  const alongX = side === 'top' || side === 'bottom';
  const at = side === 'top' ? z.y : side === 'bottom' ? z.y + z.h : side === 'left' ? z.x : z.x + z.w;
  return gapsFor(z, side).map((g) => {
    const a = alongX ? viewXY(g[0], at)[0] : viewXY(at, g[0])[0], b = alongX ? viewXY(g[1], at)[0] : viewXY(at, g[1])[0];
    return [Math.min(a, b), Math.max(a, b)];
  });
}

function drawFloorLabel(z) {
  if (z.plan && P.rot === 0) { // the design's sign in the top left corner of the room
    const o = pj(z.x + 12, (z.ext.top ? z.y + T_WALL : z.y) + 12, 0);
    ctx.save(); ctx.translate(o[0], o[1]); ctx.scale(STATION_PX, STATION_PX); townRoomSign(z.label); ctx.restore();
    return;
  }
  if (z.key === 'lounge') return; // the lounge carries no lettering on its floor (its legend chip stays)
  const T = z.glass ? T_GLASS : T_WALL;
  const ax = P.c * P.K, ay = P.s * P.K * P.tilt;
  const byv = P.c * P.K * P.tilt, bxv = -P.s * P.K * (1 - FLOOR_UPRIGHT);
  const vs = Math.min(1.8, 0.9 * Math.hypot(ax, ay) / byv);
  const ph = 24;
  let fs = 20;
  ctx.font = '800 ' + fs + 'px ' + FONT;
  let tw = ctx.measureText(z.label).width;
  const vr = viewRect(z.x, z.y, z.x + z.w, z.y + z.h); // the room as the camera sees it (the same rectangle at camera turn 0)
  const avail = (vr[2] - vr[0]) - 2 * T - 28;
  if (tw + 24 > avail) { fs = Math.max(14, fs * avail / (tw + 24)); ctx.font = '800 ' + fs + 'px ' + FONT; tw = ctx.measureText(z.label).width; }
  const w = tw + 24;
  const gaps = frontGaps(z);
  // furniture that stands where the lettering would go (z.avoid, world rectangles) pushes the label along the front edge
  const yTop = vr[3] - T - 1 - ph * vs;
  for (const r of z.avoid || []) {
    const q = viewRect(r[0], r[1], r[2], r[3]);
    if (q[3] > yTop - 4 && q[1] < vr[3]) gaps.push([q[0], q[2]]);
  }
  const clash = (x0) => gaps.some((g) => x0 < g[1] + 10 && x0 + w > g[0] - 10);
  let x = vr[0] + T + 12;
  if (clash(x)) {
    const cands = gaps.map((g) => g[1] + 10).concat([vr[2] - T - 12 - w]);
    x = cands.find((c) => c + w <= vr[2] - T - 8 && !clash(c)) ?? x;
  }
  const y = vr[3] - T - 1 - ph * vs;
  const o = projectView(x, y, 0.5);
  ctx.save();
  ctx.transform(ax, ay, bxv * vs, byv * vs, o[0], o[1]);
  townSign(w, ph);
  ctx.fillStyle = TOWN.signText;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.font = '800 ' + fs + 'px ' + FONT;
  ctx.fillText(z.label, 12, ph / 2 + 1);
  if (z.key === 'guest' && z.empty) {
    const note = 'No visitors right now';
    ctx.font = '700 17px ' + FONT;
    const nw = ctx.measureText(note).width;
    if (x + w + 14 + nw < vr[2] - T - 8) {
      ctx.fillStyle = '#4b5563';
      ctx.fillText(note, w + 14, ph / 2 + 1);
    }
  }
  ctx.restore();
}

// The navigation grid of a layout, built the first time someone needs it. It treats every solid item, the chairs of the other desks
// and the sofa cushions as obstacles; the grid is for AlifGunadi, so his own chair is free.
function layoutNav(L) {
  if (!L.nav) {
    const obstacles = L.items.map((it) => ({ x0: it.wr[0], y0: it.wr[1], x1: it.wr[2], y1: it.wr[3] }));
    for (const o of L.obstacles) if (o.owner !== OfficeRoles.MAIN_DESK) obstacles.push(o);
    L.nav = buildNavGrid({ w: L.W, h: L.H }, obstacles);
  }
  return L.nav;
}

function buildLayout(list, cols) {
  setProj(cols);
  const stacked = cols > 0;
  const groups = { trainer: [], product: [], eng: [], qa: [], guest: [] };
  list.forEach((d, index) => { groups[ZONE_OF[d.id] || 'guest'].push({ id: d.id, index }); });
  const L = { cols, zones: [], places: [], byId: new Map(), floors: [], ground: [], items: [], tags: [], obstacles: [], nav: null, ver: ++layoutVer };
  const zone = (key, x, y, w, h, row, doors) => {
    const z = Object.assign({ key, x, y, w, h, row }, ZONES[key]);
    if (!stacked) { z.glass = false; z.plan = true; } // the floor plan has solid outer walls with windows
    z.hN = z.glass ? WG : (row === 0 ? WH : WL);
    resolveDoors(z, stacked, doors);
    L.zones.push(z);
    return z;
  };
  const put = (pl) => { L.places.push(pl); L.byId.set(pl.id, pl); };
  const grid = (z, items, c) => {
    const gx = z.x + (z.w - c * CW) / 2;
    items.forEach((p, i) => put({ id: p.id, index: p.index, zone: z, x: gx + (i % c) * CW, y: z.y + HDR + Math.floor(i / c) * CH, k: 1 }));
  };
  const trainer = (z, items) => items.forEach((p) => put({ id: p.id, index: p.index, zone: z, x: z.x + (z.w - CW * TK) / 2, y: z.y + HDR, k: TK }));
  let W, H, wideZones;
  if (!stacked) {
    // The floor plan (s = x, t = y, the whole floor is PLAN_W x PLAN_H): a back row of AlifGunadi's office, Product and Engineering,
    // a front row of Quality & Security and the big Lounge & Pantry. Rooms touch; the wall between two rooms is drawn once (see addWalls).
    // The Guests room is always there (it sits against the lounge's right wall): a visitor desk (a placeholder while nobody is) and room for more.
    const split = Math.round(PLAN_H * 0.422), c1 = 285, c2 = 855, qw = 435; // CEO 285, Product 570, Engineering 420 wide; Quality & Security 435, the lounge the rest
    const n = groups.guest.length, gcols = Math.max(1, Math.ceil(n / 2)), gw = Math.max(300, gcols * CW + 60);
    W = PLAN_W + gw; H = PLAN_H;
    const zT = zone('trainer', 0, 0, c1, split, 0, [{ side: 'bottom', c: 135, len: 90 }]); // where the design has it; every door is the design's 60 px wide
    const zP = zone('product', c1, 0, c2 - c1, split, 0, [{ side: 'bottom', c: 760, len: 90 }]); // the design has it further left, but right above the lounge's sofa
    const zE = zone('eng', c2, 0, PLAN_W - c2, split, 0, [{ side: 'bottom', c: 1225, len: 90 }]); // the design's is above the TV sofa: this one keeps the way down clear
    const zQ = zone('qa', 0, split, qw, H - split, 1, [{ side: 'right', c: split + 281, len: 94 }]);
    const zL = zone('lounge', qw, split, PLAN_W - qw, H - split, 1, [{ side: 'right', c: split + 297, len: 125 }]); // the way into the Lobby, across the hub row (loungeWide)
    // a desk is placed by the middle of its desk top (cx, cy)
    const seat = (z, p, cx, cy, k) => put({ id: p.id, index: p.index, zone: z, x: cx - CX * k, y: cy - 112 * k, k });
    const [back, front] = [149, 335]; // the rows of the design: desks 186 apart, close under the top of the room
    groups.trainer.forEach((p) => seat(zT, p, 142, 238, 1)); // the same station as every other desk (the design)
    [[390, back], [570, back], [750, back], [480, front], [660, front]].forEach(([cx, cy], i) => groups.product[i] && seat(zP, groups.product[i], cx, cy, 1));
    [[960, back], [1140, back], [960, front], [1140, front]].forEach(([cx, cy], i) => groups.eng[i] && seat(zE, groups.eng[i], cx, cy, 1));
    [[120, split + 167], [300, split + 167]].forEach(([cx, cy], i) => groups.qa[i] && seat(zQ, groups.qa[i], cx, cy, 1));
    const zG = zone('guest', PLAN_W, 0, gw, split, 0, [{ side: 'bottom', c: PLAN_W + 151, len: 100 }]); // top right; its door leads down into the Lobby
    if (groups.guest.length === 1) seat(zG, groups.guest[0], PLAN_W + gw / 2, back + 59, 1); // one desk: lower in the room, as the visitor desk of the design
    else grid(zG, groups.guest, gcols);
    // the Lobby (main entrance) above the Guests room: the receptionist's desk, a bench either side; its door leads down into Guests
    const zB = zone('lobby', PLAN_W, split, gw, H - split, 1, []); // bottom right, against the lounge: the main entrance
    L.lobby = { z: zB, desk: { id: RECEPTION_ID, zone: zB, x: PLAN_W + 125 - CX, y: split + 96, k: 1 } }; // her counter under the Guests door
    wideZones = { zT, zP, zE, zQ, zL, zG, zB, split };
  } else {

    W = cols * CW + 40;
    const zw = W - 20;
    let y = 10, row = 0;
    const next = (key, h) => { const z = zone(key, 10, y, zw, h, row++); y += h + 10; return z; };
    const rows = (key) => Math.ceil(ZONE_IDS[key].length / cols);
    trainer(next('trainer', HDR + Math.ceil(CH * TK) + LBL + 12), groups.trainer);
    grid(next('product', HDR + rows('product') * CH + LBL + 22), groups.product, cols);
    grid(next('eng', HDR + rows('eng') * CH + LBL + 12), groups.eng, cols);
    grid(next('qa', HDR + rows('qa') * CH + LBL + 12), groups.qa, cols);
    next('lounge', 230 + LBL);
    const n = groups.guest.length;
    const gz = next('guest', n ? HDR + Math.ceil(n / cols) * CH + LBL + 12 : LBL + 14);
    gz.empty = !n;
    grid(gz, groups.guest, cols);
    H = y;
  }
  L.W = W; L.H = H;
  setView(P.rot, W / 2, H / 2); // the camera turns around the middle of the floor
  L.rot = P.rot; L.walls = camera.walls;
  // Which walls are shared with the next room (wide floor plan): the room above or to the left leaves the wall to its neighbour, so
  // it is drawn once; ext marks the outer walls of the floor.
  const over = (a0, a1, b0, b1) => a0 < b1 && a1 > b0;
  for (const z of L.zones) {
    z.ext = { top: true, bottom: true, left: true, right: true }; z.skip = {};
    if (stacked) continue;
    for (const q of L.zones) {
      if (q === z) continue;
      if (q.y + q.h === z.y && over(q.x, q.x + q.w, z.x, z.x + z.w)) z.ext.top = false;
      if (q.y === z.y + z.h && over(q.x, q.x + q.w, z.x, z.x + z.w)) z.ext.bottom = false;
      if (q.x + q.w === z.x && over(q.y, q.y + q.h, z.y, z.y + z.h)) z.ext.left = false;
      if (q.x === z.x + z.w && over(q.y, q.y + q.h, z.y, z.y + z.h)) z.ext.right = false;
    }
    z.skip = { top: !z.ext.top, left: !z.ext.left };
  }
  const lz = L.zones.find((z) => z.key === 'lounge');
  L.lounge = loungeGeom(lz, stacked);
  if (stacked) lz.avoid = [[L.lounge.counterX, lz.y + 34, L.lounge.counterX + 110, lz.y + 70]].concat(L.lounge.plants.map((p) => [p[0] - 12, p[1] - 12, p[0] + 12, p[1] + 12]));
  // The way from a desk's walkway to the lounge hub (wide floor plan): out of the room by its door, then along the hub row. The
  // trainer's room opens into Quality & Security, whose door leads on into the lounge.
  if (!stacked) {
    const g = L.lounge, row = g.hub.y, qd = wideZones.zQ.doors[0];
    for (const p of L.places) {
      const lane = p.y + 142 * p.k, key = p.zone.key, rx = p.x + (CX + 86) * p.k;
      if (key === 'qa') p.tail = [[rx, qd.y], [qd.x + 25, qd.y], [qd.x + 25, row]];
      else if (key === 'trainer') { const d = p.zone.doors[0], top = wideZones.split + 40, by = wideZones.zQ.w - 25; p.tail = [[d.x, lane], [d.x, top], [by, top], [by, qd.y], [qd.x + 25, qd.y], [qd.x + 25, row]]; } // over the Quality & Security desks, down beside them
      else if (key === 'guest') { const gd = p.zone.doors[0], d = lz.doors[0], side = PLAN_W + 262, low = wideZones.split - 30, edge = PLAN_W + 20; p.tail = [[edge, lane], [edge, low], [gd.c, low], [gd.c, wideZones.split + 40], [side, wideZones.split + 40], [side, d.y], [d.x, d.y], [d.x - 25, d.y]]; } // past the other guest desks, down into the Lobby, round her counter, out by the lounge's door on the hub row
      else { const d = p.zone.doors[0]; p.tail = [[d.x, lane], [d.x, row]]; }
    }
  }

  // base slab (corridor) and zone floors
  const SLAB = stacked ? 9 : 14;
  const flatPlan = !stacked && P.rot === 0; // the floor plan seen straight from the front: drawn as the design (town-style.js)
  if (!flatPlan) L.floors.push(() => {
    const so = shadowOffset(18);
    flat(so[0], so[1], W + so[0], H + so[1], -SLAB, 'rgba(31,42,55,0.10)');
    if (stacked) box(0, 0, W, H, -SLAB, -2, CORRIDOR, { noShadow: true });
    else box(0, 0, W, H, -SLAB, -2, TOWN.stone, { noShadow: true, flank: TOWN.stoneFlank }); // the thickness of the floor
  });
  for (const z of L.zones) {
    L.floors.push(() => {
      if (!stacked) {
        box(z.x, z.y, z.x + z.w, z.y + z.h, -2, 0, TOWN.stone, { noShadow: true, top: z.floor });
        townFloor(z);
        if (flatPlan) return; // the walls between rooms are the borders of the design
        const q = [pj(z.x, z.y, 0), pj(z.x + z.w, z.y, 0), pj(z.x + z.w, z.y + z.h, 0), pj(z.x, z.y + z.h, 0)];
        ctx.beginPath();
        q.forEach((c, i) => (i ? ctx.lineTo(c[0], c[1]) : ctx.moveTo(c[0], c[1])));
        ctx.closePath();
        ctx.strokeStyle = z.stroke; ctx.lineWidth = 1.5; ctx.stroke();
        return;
      }
      box(z.x, z.y, z.x + z.w, z.y + z.h, -2, 0, z.floor, { noShadow: true });
      ctx.strokeStyle = 'rgba(255,255,255,0.4)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = z.x + 40; x < z.x + z.w - 4; x += 40) {
        const a = pj(x, z.y + 4, 0), b = pj(x, z.y + z.h - 4, 0);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      for (let y = z.y + 40; y < z.y + z.h - 4; y += 40) {
        const a = pj(z.x + 4, y, 0), b = pj(z.x + z.w - 4, y, 0);
        ctx.moveTo(a[0], a[1]); ctx.lineTo(b[0], b[1]);
      }
      ctx.stroke();
    });
    L.ground.push(() => drawFloorLabel(z));
  }
  if (flatPlan) {
    // a threshold in every door, the outline round the whole plan, and the back wall with its roof and windows drawn whole (with the walls
    // Down only its low edge, townBackWall)
    const lowBack = camera.walls === 'down', backH = (lowBack ? TOWN_BACK_LOW_H : TOWN_BACK_H) * STATION_PX;
    L.floors.push(() => {
      for (const z of L.zones) for (const d of z.doors) {
        const T = T_WALL, a = d.c - d.len / 2, b = d.c + d.len / 2;
        if (d.side === 'bottom') flat(a, z.y + z.h - T, b, z.y + z.h, 0.2, TOWN.trim);
        else if (d.side === 'right') flat(z.x + z.w - T, a, z.x + z.w, b, 0.2, TOWN.trim);
        else if (d.side === 'left') flat(z.x, a, z.x + T, b, 0.2, TOWN.trim);
        else flat(a, z.y, b, z.y + T, 0.2, TOWN.trim);
      }
    });
    L.ground.push(() => {
      const a = pj(0, 0, 0), b = pj(W, H, 0), top = pj(0, T_WALL, 0)[1] - backH;
      ctx.beginPath(); ctx.rect(a[0], top, b[0] - a[0], b[1] - top);
      ctx.lineWidth = 2; ctx.strokeStyle = 'rgba(58,36,24,0.55)'; ctx.stroke();
    });
    addItem(L, 0, 0, W, T_WALL, () => { const a = pj(0, T_WALL, 0), b = pj(W, T_WALL, 0); townBackWall(a[0], b[0], a[1], lowBack); }, lowBack ? WF : WX);
    const bw = L.items[L.items.length - 1], f = pjr(0, T_WALL, 0);
    bw.sb = [f[0], f[1] - backH - 2, pjr(W, T_WALL, 0)[0], f[1] + 2];
  } else if (!stacked) {
    // a translucent strip along the two front edges of the floor (whichever they are at this camera turn)
    L.floors.push(() => {
      const strips = { top: [0, 4, W, 18], bottom: [0, H - 18, W, H - 4], left: [4, 0, 18, H], right: [W - 18, 0, W - 4, H] };
      for (const side of Object.keys(strips)) {
        const r = wallRole(side);
        if (r === 'S' || r === 'E') flat(strips[side][0], strips[side][1], strips[side][2], strips[side][3], 0.3, 'rgba(255,255,255,0.35)');
      }
    });
  }
  for (const z of L.zones) { addWalls(L, z); addProps(L, z); }
  for (const p of L.places) addDesk(L, p);
  if (L.lobby) addLobby(L);
  addLounge(L);
  if (flatPlan) addPlanDecor(L);

  // scene extents (scene px, before the css scale)
  P.ox = 0; P.oy = 0;
  const cs = [pj(0, 0, 0), pj(W, 0, 0), pj(0, H, 0), pj(W, H, 0)];
  const us = cs.map((c) => c[0]), vs = cs.map((c) => c[1]);
  const minU = Math.min(...us), maxU = Math.max(...us), minV = Math.min(...vs), maxV = Math.max(...vs);
  const padX = 12, extra = (stacked ? WH : WX + (P.s === 0 ? 24 : 0)) * P.zk + 6;
  L.sceneW = maxU - minU + padX * 2;
  L.ox = padX - minU;
  L.sceneH = maxV - minV + extra + SLAB * P.zk + 16;
  L.oy = extra - minV;
  return L;
}

// Glass windows on the inside of an outer back wall (only when that face is turned towards the camera and the wall is tall enough).
const WIN_FACE = { top: '+y', bottom: '-y', left: '+x', right: '-x' };
function drawWindows(side, x0, y0, x1, y1, h) {
  const face = WIN_FACE[side], front = face === FRONT_SIDE[P.rot];
  if (!front && !(P.s > 0 && face === FLANK_SIDE[P.rot])) return;
  const along = side === 'top' || side === 'bottom', a0 = along ? x0 : y0, len = (along ? x1 : y1) - a0;
  if (len < 70) return;
  const n = Math.max(1, Math.floor(len / 120)), plane = face === '+y' ? y1 : face === '-y' ? y0 : face === '+x' ? x1 : x0;
  const z0 = h * 0.3, z1 = h * 0.82;
  const q = (u, z) => (along ? pj(u, plane, z) : pj(plane, u, z));
  for (let i = 0; i < n; i++) {
    const c = a0 + (i + 0.5) * len / n, p0 = c - 28, p1 = c + 28;
    fillPoly([q(p0, z0), q(p1, z0), q(p1, z1), q(p0, z1)], front ? '#bfd9ff' : '#cfe2ff');
    ctx.strokeStyle = front ? '#8fb4f2' : '#9dbdf0';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function addWalls(L, z) {
  const plan = L.cols === 0; // the wide floor plan: outer walls are light with windows, walls between rooms are low curbs in the room's colour
  const g = !!z.glass, T = g ? T_GLASS : T_WALL;
  // wall items are marked so a click on a wall (above the floor line it stands on) is refused (see hitTest in control.js)
  const wall = (side, x0, y0, x1, y1) => {
    const h = wallHeight(z, side), ext = z.ext[side];
    if (plan && P.rot === 0) {
      // as the design: an outer wall is the plan's outline (the back one is drawn whole, see buildLayout), a wall between two rooms a
      // flat curb in the colour of the upper or left room with an ink edge. With the walls Up every wall but the back one stands up.
      const up = camera.walls === 'up' && !(ext && side === 'top');
      addItem(L, x0, y0, x1, y1, up ? () => townWallUp(x0, y0, x1, y1, h, ext ? TOWN.plaster : z.wall) : ext ? () => {} : () => {
        const q = [pj(x0, y0, 0), pj(x1, y0, 0), pj(x1, y1, 0), pj(x0, y1, 0)];
        fillPoly(q, z.wall); ctx.lineWidth = 1; ctx.strokeStyle = TOWN.inkSolid; ctx.stroke();
      }, h);
      const it = L.items[L.items.length - 1]; it.wall = true; it.h = h;
      return;
    }
    const col = g ? '#8fcbe6' : plan ? (ext ? TOWN.plaster : TOWN.ledge) : z.wall;
    const o = g ? { glass: true, noShadow: true } : plan && ext ? { top: TOWN.plasterTop, flank: TOWN.trim } : plan ? { top: TOWN.ledgeTop, flank: TOWN.trim } : {};
    addItem(L, x0, y0, x1, y1, () => { box(x0, y0, x1, y1, 0, h, col, o); if (plan && ext && h >= 30) { if (P.s === 0) { if (side === 'top') { townWindows(x0, x1, y1, h); townRoof(x0, y0, x1, y1, h); } } else drawWindows(side, x0, y0, x1, y1, h); } }, h);
    const it = L.items[L.items.length - 1]; it.wall = true; it.h = h;
  };
  const sk = z.skip, x0 = sk.left ? z.x : z.x + T;
  if (!sk.top) runs(x0, z.x + z.w, gapsFor(z, 'top')).forEach(([a, b]) => wall('top', a, z.y, b, z.y + T));
  if (!sk.left) runs(z.y, z.y + z.h, gapsFor(z, 'left')).forEach(([a, b]) => wall('left', z.x, a, z.x + T, b));
  runs(x0, z.x + z.w, gapsFor(z, 'bottom')).forEach(([a, b]) => wall('bottom', a, z.y + z.h - T, b, z.y + z.h));
  runs(z.y + (sk.top ? 0 : T), z.y + z.h - T, gapsFor(z, 'right')).forEach(([a, b]) => wall('right', z.x + z.w - T, a, z.x + z.w, b));
}

// The four walls of a room, by the direction they face in the world.
const WALL_NORMAL = { top: [0, -1], left: [-1, 0], bottom: [0, 1], right: [1, 0] };
// Which way a wall faces in the view: 'N' and 'W' are the back walls (tall), 'S' and 'E' the front ones (low), seen from the camera.
function wallRole(side) {
  const n = WALL_NORMAL[side], v = viewDir(n[0], n[1]);
  return v[1] < 0 ? 'N' : v[1] > 0 ? 'S' : v[0] < 0 ? 'W' : 'E';
}
// Wall height by mode: 'up' = every wall full height, 'cut' = the two back walls tall and the front ones low (a cutaway), 'down' = only a low edge.
function wallHeight(z, side) {
  const g = !!z.glass;
  if (camera.walls === 'down') return WF;
  if (z.plan) { // wide floor plan: tall outer back walls, low curbs between rooms and at the front
    const ext = z.ext[side];
    if (camera.walls === 'up') return ext && (P.s > 0 || wallRole(side) === 'N') ? WX : WH; // seen from the front (s = 0) only the back wall is that tall: the outer side and front walls stand as high as the ones between rooms
    const r = wallRole(side);
    return r === 'N' || (r === 'W' && P.s > 0) ? (ext ? WX : WL) : WF; // seen from the front (s = 0) only the back wall is tall; the side walls are curbs
  }
  if (camera.walls === 'up') return g ? WG : WH;
  switch (wallRole(side)) {
    case 'N': return z.hN;
    case 'W': return g ? WG : WH;
    default: return g ? WG : WF;
  }
}

function drawPlant(x, y, r) {
  if (P.s === 0) { drawBush(x, y, r); return; }
  const k = r / 12;
  box(x - 7, y - 7, x + 7, y + 7, 0, 11, '#b7794a');
  const c = pj(x, y, 11);
  for (const [dx, dy, rad, col] of [[-5, -6, 8, '#3f9d5a'], [6, -8, 8, '#4fb36b'], [0, -17, 9, '#2f8a4c'], [0, -9, 9, '#3f9d5a']]) {
    circle(c[0] + dx * k, c[1] + dy * k, rad * k, col);
  }
}
function addPlant(L, x, y, r) { addItem(L, x - 9, y - 9, x + 9, y + 9, () => drawPlant(x, y, r)); }

// The Lobby: the receptionist's desk (the ordinary desk drawing, plaque "Receptionist"; she is drawn by reception.js), a bench on each side of the
// way in from the Guests room, a rug and plants. Every solid piece is an obstacle for the walkers like any other item.
function addLobby(L) {
  const z = L.lobby.z, X = z.x, Y = z.y;
  addDesk(L, L.lobby.desk); // her counter (addDesk draws the reception counter for RECEPTION_ID)
  L.ground.push(() => townRect(X + 84, Y + 9, X + 189, Y + 34, 4.5, '#b5835a', 1)); // the door mat under the Guests door
  addItem(L, X + 24, Y + 484, X + 153, Y + 528, () => townRect(X + 24, Y + 484, X + 153, Y + 528, 7.5, '#8b7bd8', 1), 20); // a bench
  addItem(L, X + 232, Y + 500, X + 283, Y + 534, () => townBush(X + 232, Y + 506), 30); // a bush in the corner beside it
}

// What the design has besides the desks and the lounge: the round rug and a bush in the CEO office, and trees on the grass behind the back
// wall (drawn in its scale, above the roof, kept inside the canvas). The bush is solid like any other item; the rug and the trees are ground.
function addPlanDecor(L) {
  const zT = L.zones.find((z) => z.key === 'trainer');
  if (zT) {
    const X = zT.x, Y = zT.y;
    L.ground.push(() => townEllipse(X + 18, Y + 297, X + 69, Y + 334.5, '#c9ab78', 1));
    addItem(L, X + 189, Y + 331, X + 240, Y + 366, () => townBush(X + 189, Y + 337.6), 30);
  }
  const k = L.W / 1052; // world units per design px across (the design's building is 1052 px wide)
  L.ground.push(() => {
    const u = STATION_PX, roof = pj(0, T_WALL, 0)[1] - 48 * u;
    for (const [dx, dy] of [[16, -44], [276, -54], [616, -48], [906, -54], [1016, -34]]) townTree(pj(dx * k, 0, 0)[0], Math.max(roof + dy * u, 8 * u + 2), u);
  });
}

function addProps(L, z) {
  if (L.cols === 0) return; // the wide floor plan keeps the rooms bare: furniture is the desks and the lounge
  const x = z.x, y = z.y, w = z.w, h = z.h;
  if (z.key === 'trainer') {
    addPlant(L, x + w - 24, y + 70, 12);
  } else if (z.key === 'product') {
    // whiteboard on the north wall
    const bx = x + w - 210, by = y + T_WALL;
    addItem(L, bx, by, bx + 190, by + 1, () => {
      vface(by + 0.5, bx, bx + 190, 7, 25, '#ffffff');
      // outline follows the wall plane (four projected corners), not a screen-aligned rectangle
      const q = [pj(bx, by + 0.5, 7), pj(bx + 190, by + 0.5, 7), pj(bx + 190, by + 0.5, 25), pj(bx, by + 0.5, 25)];
      ctx.strokeStyle = '#94a3b8'; ctx.lineWidth = 1.5; ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(q[0][0], q[0][1]);
      for (let i = 1; i < 4; i++) ctx.lineTo(q[i][0], q[i][1]);
      ctx.closePath();
      ctx.stroke();
      [['#2f6fe0', 14, 60], ['#d23c3c', 70, 40], ['#1f9d55', 118, 56]].forEach(([c, a, len]) => {
        for (const [zz, f] of [[20, 0.6], [14, 1]]) {
          const p0 = pj(bx + a, by + 0.5, zz), p1 = pj(bx + a + len * f, by + 0.5, zz);
          limb(p0[0], p0[1], p1[0], p1[1], 2, c);
        }
      });
    });
    // discussion table
    const tw = 150, th = 34, tx = x + (w - tw) / 2, ty = y + h - th - 14;
    addItem(L, tx, ty, tx + tw, ty + th, () => {
      box(tx, ty, tx + tw, ty + th, 0, 18, '#c9a074');
      flat(tx + 30, ty + 8, tx + 52, ty + 20, 18.3, '#f8fafc');
      box(tx + 96, ty + 13, tx + 104, ty + 21, 18, 24, '#ffffff', { noShadow: true });
    });
  } else if (z.key === 'eng') {
    // small server rack
    const rx = x + w - 72, ry = y + T_WALL + 4;
    addItem(L, rx, ry, rx + 56, ry + 16, () => {
      box(rx, ry, rx + 56, ry + 16, 0, 40, '#374151');
      for (let i = 0; i < 3; i++) {
        vface(ry + 16, rx + 4 + i * 17, rx + 18 + i * 17, 8, 34, '#4b5563');
        const c = pj(rx + 11 + i * 17, ry + 16, 21);
        circle(c[0], c[1], 2.2, i === 1 ? '#38bdf8' : '#4ade80');
      }
    });
  }
}

function addLounge(L) {
  if (L.lounge.wide) { addLoungeWide(L); return; }
  const g = L.lounge, z = g.z, X = z.x, Y = z.y, w = z.w, t = g.table, sx = g.sx;
  // low things that characters sit on are drawn in the ground pass
  L.ground.push(() => {
    if (g.wide) flat(X + 170, Y + 150, X + 480, Y + 350, 0.2, '#dccbf0'); // the rug under the meeting table
    for (let i = 0; i < 3; i++) box(sx + 47 + i * 50, Y + 52, sx + 95 + i * 50, Y + 80, 0, SEAT, '#e08a78', { noShadow: true });
    g.seats.forEach((s) => box(s[0] - 9, s[1] - 9, s[0] + 9, s[1] + 9, 0, SEAT, '#6b7280', { noShadow: true }));
  });
  for (let i = 0; i < 3; i++) L.obstacles.push({ x0: sx + 47 + i * 50, y0: Y + 52, x1: sx + 95 + i * 50, y1: Y + 80 }); // sofa cushions
  g.seats.forEach((s) => L.obstacles.push({ x0: s[0] - 9, y0: s[1] - 9, x1: s[0] + 9, y1: s[1] + 9 }));
  addBoxItem(L, sx + 46, Y + 40, sx + 196, Y + 52, 0, 34, '#d9776a');
  addBoxItem(L, sx + 38, Y + 40, sx + 46, Y + 80, 0, 22, '#c26a5a');
  addBoxItem(L, sx + 196, Y + 40, sx + 204, Y + 80, 0, 22, '#c26a5a');
  // coffee counter, machine and cups
  const cx0 = g.counterX;
  addItem(L, cx0, Y + 34, cx0 + 110, Y + 70, () => {
    box(cx0, Y + 34, cx0 + 110, Y + 70, 0, 30, '#8b6b4f');
    box(cx0 + 10, Y + 36, cx0 + 40, Y + 58, 30, 52, '#374151', { noShadow: true });
    const c = pj(cx0 + 25, Y + 58, 44);
    circle(c[0], c[1], 2.6, '#f87171');
    box(cx0 + 62, Y + 52, cx0 + 70, Y + 60, 30, 35, '#ffffff', { noShadow: true });
    box(cx0 + 82, Y + 52, cx0 + 90, Y + 60, 30, 35, '#ffffff', { noShadow: true });
  });
  // meeting table
  addItem(L, t.x0, t.y0, t.x1, t.y1, () => {
    box(t.x0, t.y0, t.x1, t.y1, 0, 20, '#c9a074');
    flat(t.x0 + 12, t.y0 + 10, t.x0 + 40, t.y0 + 26, 20.3, 'rgba(255,255,255,0.35)');
    box(t.x1 - 36, t.y0 + 22, t.x1 - 28, t.y0 + 30, 20, 26, '#ffffff', { noShadow: true });
  });
  g.plants.forEach((p) => addPlant(L, p[0], p[1], 12));
}

// The furniture of the wide lounge (loungeWide), drawn flat as in the design. The sofas and the rug lie on the floor (the cushions are
// obstacles); the TV, the arcade machines and the pantry are depth-sorted items. The screens are lit as in the design and change colour
// while somebody uses them (dyn, see render-cache.js).
function addLoungeWide(L) {
  const g = L.lounge, first = g.firstPlay;
  const glow = (seed) => ['#60a5fa', '#f472b6', '#facc15', '#34d399'][Math.floor(animT / 700 + seed) % 4];
  const used = (i) => !!slotOwner[first + i];
  const sb = (r, top) => { const a = pjr(r[0], top, 0), b = pjr(r[2], r[3], 0); return [a[0] - 2, a[1] - 2, b[0] + 2, b[1] + 2]; };
  L.ground.push(() => {
    const [r0, r1, r2, r3] = g.rug;
    townRect(r0, r1, r2, r3, 24, '#d6b77c', 3, TOWN.trim);
    townEllipse(r0 + 14, r1 + 14, r2 - 14, r3 - 14, '#c9a869', 1.5, TOWN.trim); // the duel arena: a ring on the rug, a middle line and a mark for each pet
    const ar = g.arena, mid = pjr((r0 + r2) / 2, r1 + 20, 0), mid2 = pjr((r0 + r2) / 2, r3 - 20, 0);
    for (const m of [ar.me, ar.foe]) townEllipse(m[0] - 17, m[1] - 9, m[0] + 17, m[1] + 9, '#b98f4d', 1.2, TOWN.trim);
    ctx.save(); ctx.strokeStyle = TOWN.trim; ctx.lineWidth = 1.5; ctx.setLineDash([6, 5]); ctx.beginPath(); ctx.moveTo(mid[0], mid[1]); ctx.lineTo(mid2[0], mid2[1]); ctx.stroke(); ctx.restore();
    townRect(...g.sofa.back, 7.5, '#6d5bb8', 1);
    for (const c of g.sofa.cushions) townRect(...c, 9, '#8b7bd8', 1);
    townRect(...g.tv.couch, 12, '#8b7bd8', 1); // one plain cushion, as the design shows it (its seats are only places to sit)
  });
  for (const r of [g.sofa.back, ...g.sofa.cushions, g.tv.couch]) L.obstacles.push({ x0: r[0], y0: r[1], x1: r[2], y1: r[3] });
  const [t0, t1, t2, t3] = g.tv.screen;
  addItem(L, t0, t1, t2, t3, () => {
    const on = used(0) || used(1);
    townRect(t0, t1, t2, t3, 3, '#1f1913', 1);
    townRect(t0 + 6, t1 + 3, t2 - 6, t3 - 5, 1.5, on ? glow(0) : '#22d3ee');
  }, 20);
  L.items[L.items.length - 1].dyn = true;
  g.arcade.forEach(([x0, y0, x1, y1], i) => {
    const top = y0 - 52;
    addItem(L, x0, y0, x1, y1, () => {
      const on = used(2 + i);
      townRect(x0, top, x1, y1, 7.5, '#3b2a6b', 1);
      townRect(x0 + 7.5, top + 8, x1 - 6, top + 36, 3, on ? glow(i * 2 + 1) : (i ? '#f472b6' : '#22d3ee'));
      townRect(x0 + 10.5, top + 47, x1 - 9, top + 60, 3, '#1e1b4b');
      townEllipse(x0 + 13, top + 59.5, x0 + 22, top + 69, '#ef4444'); townEllipse(x0 + 34, top + 59.5, x0 + 43, top + 69, '#facc15'); // the buttons
    }, 60);
    const it = L.items[L.items.length - 1]; it.dyn = true; it.sb = sb([x0, y0, x1, y1], top);
  });
  const P0 = g.pantry, c = P0.counter;
  addItem(L, c[0], c[1], c[2], c[3], () => {
    townRect(...c, 9, '#d9c7a0', 1);
    townRect(...P0.machine, 4.5, '#334155', 1);
    townEllipse(P0.machine[0] + 9, P0.machine[1] + 6, P0.machine[0] + 21, P0.machine[1] + 15.4, '#ef4444'); // its red light
    townRect(...P0.fridge, 6, '#e2e8f0', 1);
  }, 30);
  L.items[L.items.length - 1].sb = sb(c, P0.fridge[1]);
  const X = g.z.x, Y = g.z.y;
  addItem(L, X + 774, Y + 510, X + 825, Y + 544, () => townBush(X + 774, Y + 515.8), 30); // a bush in the front right corner
}

function addDesk(L, p) {
  const k = p.k, id = p.id, ox = p.x, oy = p.y;
  const X = (d) => ox + (CX + d) * k, Y = (v) => oy + v * k; // d = offset from the desk centre
  L.obstacles.push({ x0: X(-18), y0: Y(62), x1: X(18), y1: Y(96), owner: id }); // the chair (the owner's own chair is free for the owner)
  // The station of the design, drawn flat in its own frame (town-style.js): the design's seat point goes where the owner sits.
  const s = STATION_PX * k, seat = [X(0), Y(78), SEAT];
  const frame = (draw) => () => {
    const o = pj(seat[0], seat[1], seat[2]);
    ctx.save();
    if ((deskMap.get(id) || {}).placeholder) ctx.globalAlpha *= 0.5; // the empty "Guest" desk of the design: faded, nobody there
    ctx.translate(o[0], o[1]); ctx.scale(s, s); ctx.translate(-STATION_SEAT[0], -STATION_SEAT[1]);
    draw();
    ctx.restore();
  };
  const area = (y0, y1) => { const o = pjr(seat[0], seat[1], seat[2]); return [o[0] - 50 * s, o[1] + (y0 - STATION_SEAT[1]) * s, o[0] + 50 * s, o[1] + (y1 - STATION_SEAT[1]) * s]; };
  // the chair back, behind the seated owner (the receptionist has none: her counter is a plain one)
  if (id !== RECEPTION_ID) {
    addItem(L, X(-20), Y(56), X(20), Y(62), frame(drawStationChair));
    L.items[L.items.length - 1].sb = area(16, 60);
  }
  // the desk with its things, the monitor and the plaque, in front of the owner; the plaque's dot shows the desk status (grey while away)
  addItem(L, X(-75), Y(100), X(75), Y(124), frame(() => {
    const a = agents.get(id), away = !!a && a.s > 0.5;
    const st = (deskMap.get(id) || {}).status || 'idle';
    const text = plaqueText(id, roleOf(id).label);
    if (id === RECEPTION_ID) { drawReceptionCounter(plusYVisible() ? text : ''); return; }
    drawStationDesk(STATION_PROPS[id] ? id : 'guest', st, away, plusYVisible() ? text : '', away ? STATUS_COLOR.idle : (STATUS_COLOR[st] || STATUS_COLOR.idle));
  }));
  L.items[L.items.length - 1].sb = area(36, 114);
  // its look depends on whether the owner is at the desk and on the status: one cached sprite per state (render-cache.js)
  L.items[L.items.length - 1].state = () => ((agents.get(id) || {}).s > 0.5 ? 'away' : 'home') + ((deskMap.get(id) || {}).status || 'idle') + ((deskMap.get(id) || {}).placeholder ? ':empty' : '');
}
