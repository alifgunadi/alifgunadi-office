'use strict';

// ---------- orders: AlifGunadi sends a character to the lounge or the CEO room, or asks it to follow him (pure, no DOM) ----------
// For fun and local to the page: nothing is sent to the server and no status changes. A character that has real work (its desk is
// working or waiting) cannot be sent anywhere, and one that is away goes back to its desk the moment work arrives, so the picture
// never lies about what the agent is doing. The runtime (walking, the buttons) is in orders.js. Needs nav.js (navFree).

const ORDERS = [
  { id: 'lounge', label: 'To the lounge', icon: '\u{1F6CB}' },
  { id: 'ceo', label: 'To the CEO room', icon: '\u{1F3E2}' },
  { id: 'follow', label: 'Follow me', icon: '\u{1F6B6}' },
  { id: 'back', label: 'Back to desk', icon: '\u{1FA91}' },
];

const ORDER_LOUNGE_MS = 120000;   // how long somebody sent to the lounge from its desk stays before it goes back by itself
const ORDER_STAY_MS = 90000;      // how long somebody stays in the CEO room (or at the lounge spot) before it goes back
const ORDER_FOLLOW_MS = 120000;   // how long somebody follows him
const MAX_FOLLOWERS = 3;
const FOLLOW_GAP = 55;            // where a follower likes to stand: this far from him (and twice as far on the outer ring)
const FOLLOW_SLACK = 30;          // it only walks when it is farther than FOLLOW_GAP + FOLLOW_SLACK
const FOLLOW_SPEED_MUL = 1.2;     // a follower walks a little faster than usual, but not as fast as he flies
const ORDER_SPOT_GAP = 30;        // two characters are never sent to places closer than this

function orderById(id) {
  return ORDERS.find((o) => o.id === id) || null;
}

// Why an order cannot be given now ('' when it can). status = the state of the character's desk, ordered = it is already away on an order.
function orderBlocked(orderId, status, ordered) {
  if (!orderById(orderId)) return 'Unknown order';
  if (orderId === 'back') return ordered ? '' : 'Not sent anywhere yet';
  if (status === 'working') return 'Busy working';
  if (status === 'waiting') return 'Waiting for input';
  return '';
}

const ORDER_REPLIES = {
  lounge: ['Off to the lounge!', 'OK, coffee break', 'Nice, a break'],
  ceo: ['Off to the CEO room', 'OK boss, on my way', 'Heading to the CEO room'],
  follow: ["OK, I'll follow!", 'Right behind you', "Let's go!"],
  back: ['OK, back to my desk', 'Sure, back to work', 'Heading back now'],
};

function orderReply(orderId, n) {
  const pool = ORDER_REPLIES[orderId];
  if (!pool) return '';
  return pool[Math.abs(Math.floor(Number(n) || 0)) % pool.length];
}

// Free places for somebody sent into a room: cells on rings around `center` inside rect [x0, y0, x1, y1], none close to a place in `taken`
// ([[x, y], ...]) and the ones nearest to `from` first. g is the navigation grid (nav.js).
function orderSpots(g, center, rect, taken, from) {
  const out = [];
  for (const r of [40, 75, 110, 145]) {
    for (let i = 0; i < 12; i++) {
      const t = (i / 12) * Math.PI * 2, x = center[0] + Math.cos(t) * r, y = center[1] + Math.sin(t) * r;
      if (x < rect[0] || x > rect[2] || y < rect[1] || y > rect[3] || !navFree(g, x, y)) continue;
      if ((taken || []).some((q) => Math.hypot(q[0] - x, q[1] - y) < ORDER_SPOT_GAP)) continue;
      out.push({ x, y, score: Math.hypot(x - from.x, y - from.y) + r * 0.5 });
    }
  }
  out.sort((a, b) => a.score - b.score);
  return out.map((c) => [c.x, c.y]);
}

// Where a follower can stand next to the owner: rings of FOLLOW_GAP and twice that, nearest to the follower first.
function followSpots(g, owner, from, taken) {
  const out = [];
  for (const ring of [1, 2]) {
    for (let i = 0; i < 10; i++) {
      const t = (i / 10) * Math.PI * 2, x = owner.x + Math.cos(t) * FOLLOW_GAP * ring, y = owner.y + Math.sin(t) * FOLLOW_GAP * ring;
      if (!navFree(g, x, y)) continue;
      if ((taken || []).some((q) => Math.hypot(q[0] - x, q[1] - y) < ORDER_SPOT_GAP)) continue;
      out.push({ x, y, score: Math.hypot(x - from.x, y - from.y) + (ring > 1 ? 40 : 0) });
    }
  }
  out.sort((a, b) => a.score - b.score);
  return out.map((c) => [c.x, c.y]);
}

// Is a follower far enough from him that it should walk?
function followNeedsWalk(from, owner) {
  return Math.hypot(from.x - owner.x, from.y - owner.y) > FOLLOW_GAP + FOLLOW_SLACK;
}
