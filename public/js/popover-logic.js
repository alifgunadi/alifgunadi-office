'use strict';

// ---------- where the pop-up above a character goes (pure: numbers in, numbers out; popover.js does the DOM) ----------
// All values are css px in the same box (the stage wrap). anchor is the character: x the middle of its head, y the top of its box, y2 (optional) the
// bottom of its box. The pop-up sits above the head when it fits under `inset`, else below the character, else on the side with more room; it is
// clamped inside bounds minus inset, and the tail (tailX, measured from the pop-up's left edge) keeps pointing at the anchor, but never closer to a
// corner than `tail` so it stays on the straight part of the rounded border. Bad numbers count as 0.

function placePopover(o) {
  const num = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
  o = o || {};
  const a = o.anchor || {}, s = o.size || {}, b = o.bounds || {};
  const w = Math.max(0, num(s.w)), h = Math.max(0, num(s.h)), bw = Math.max(0, num(b.w)), bh = Math.max(0, num(b.h));
  const inset = Math.max(0, num(o.inset)), gap = Math.max(0, num(o.gap)), tail = Math.max(0, num(o.tail));
  const ax = num(a.x), ay = num(a.y), ay2 = typeof a.y2 === 'number' && isFinite(a.y2) ? Math.max(ay, a.y2) : ay;
  const x = Math.min(Math.max(inset, bw - inset - w), Math.max(inset, ax - w / 2));
  const above = ay - gap - inset, below = bh - inset - (ay2 + gap);
  const side = h <= above ? 'above' : h <= below ? 'below' : below > above ? 'below' : 'above';
  const y = Math.min(Math.max(inset, bh - inset - h), Math.max(inset, side === 'above' ? ay - gap - h : ay2 + gap));
  const clear = Math.min(tail, w / 2);
  return { x, y, side, tailX: Math.min(w - clear, Math.max(clear, ax - x)) };
}
