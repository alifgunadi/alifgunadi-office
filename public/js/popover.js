'use strict';

// ---------- the pop-up above a character (like the interaction menu of The Sims) ----------
// A click on a character opens its card here: the agent actions (agent-card.js), the dragon's card (pet-care.js) or the receptionist's (reception.js).
// Each kind has its own element (class char-pop, child of .stage-wrap); one is open at a time and it sits above the head with a tail pointing at it
// (the maths is placePopover in popover-logic.js). It costs nothing while closed. While open, render() (scene.js) calls placeCharPopover() once per
// frame: it reads the anchor box the character was drawn with (hitR, css px of the canvas), and writes one CSS transform only when the place moved by
// half a pixel. Nothing here reads layout per frame: the size of the pop-up, of the stage and of the canvas come from one ResizeObserver, the offset
// of the canvas from the stage wrap is measured again only when one of them resized or the stage scrolled. No loop, timer or drawing of its own,
// and it never asks for a redraw. Needs core.js (canvas, stage), popover-logic.js.

const POP_INSET = 16;  // clear of the edges of the stage: --stage-inset
const POP_SB = 12;     // and of its thin scrollbar: --stage-sb
const POP_GAP = 12;    // between the character's box and the pop-up (room for the tail)
const POP_TAIL = 24;   // the tail stays this far from a corner of the pop-up
const popWrap = document.querySelector('.stage-wrap');
let charPopOpen = false; // read by render() in scene.js
const pop = { el: null, tail: null, anchor: null, opener: null, w: 0, h: 0, ox: 0, oy: 0, bw: 0, bh: 0, x: NaN, y: NaN, tailX: NaN, side: '', placed: false, dirty: true };

function measureCharPop() {
  const c = canvas.getBoundingClientRect(), w = popWrap.getBoundingClientRect();
  pop.ox = c.left - w.left; pop.oy = c.top - w.top;
  pop.bw = w.width - POP_SB; pop.bh = w.height - POP_SB;
  pop.dirty = false;
}

// Called at the end of render() while a pop-up is open. `anchor` returns the box of the character (or null: the pop-up stays where it is).
function placeCharPopover() {
  if (pop.dirty) measureCharPop();
  const r = pop.anchor && pop.anchor();
  if (!r) return;
  const p = placePopover({ anchor: { x: pop.ox + r.x + r.w / 2, y: pop.oy + r.y, y2: pop.oy + r.y + r.h }, size: { w: pop.w, h: pop.h }, bounds: { w: pop.bw, h: pop.bh }, inset: POP_INSET, gap: POP_GAP, tail: POP_TAIL });
  if (!(Math.abs(p.x - pop.x) < 0.5 && Math.abs(p.y - pop.y) < 0.5)) {
    pop.x = p.x; pop.y = p.y;
    pop.el.style.transform = 'translate3d(' + Math.round(p.x) + 'px,' + Math.round(p.y) + 'px,0)';
  }
  if (p.side !== pop.side) { pop.side = p.side; pop.el.dataset.side = p.side; }
  if (!(Math.abs(p.tailX - pop.tailX) < 0.5)) { pop.tailX = p.tailX; pop.tail.style.left = Math.round(p.tailX) + 'px'; }
  if (!pop.placed) { pop.placed = true; pop.el.classList.remove('is-unplaced'); }
}

// Show `el` above the box that `anchor()` returns. Switching to another character of the same kind just moves it. With `focusIn` (opened from the
// keyboard) focus goes inside and comes back to the opener when it closes; a mouse click does not take focus.
function openCharPop(el, anchor, focusIn) {
  const again = charPopOpen && pop.el === el;
  if (charPopOpen && !again) closeCharPop();
  pop.anchor = anchor;
  if (!again) {
    pop.el = el; pop.tail = el.querySelector('.char-pop-tail'); pop.opener = focusIn ? document.activeElement : null;
    pop.x = pop.y = pop.tailX = NaN; pop.side = ''; pop.placed = false;
    el.classList.add('is-unplaced'); // invisible until it has a place
    el.hidden = false;
    charPopOpen = true;
    if (popObserver) popObserver.observe(el);
  }
  pop.w = el.offsetWidth; pop.h = el.offsetHeight; // once per open; later changes of the content arrive through the observer
  pop.dirty = true;
  placeCharPopover();
  if (focusIn && pop.placed) { const f = el.querySelector('[aria-selected="true"]') || el.querySelector('button:not(:disabled)'); if (f) f.focus({ preventScroll: true }); }
}

// Hide it (only when `el` is the open one, if given). Focus that was inside goes back to the opener, or to the stage.
function closeCharPop(el) {
  if (!charPopOpen || (el && pop.el !== el)) return;
  const e = pop.el, hadFocus = e.contains(document.activeElement), back = pop.opener && pop.opener.isConnected ? pop.opener : stage;
  charPopOpen = false;
  if (popObserver) popObserver.unobserve(e);
  e.hidden = true;
  pop.el = pop.tail = pop.anchor = pop.opener = null;
  if (hadFocus) back.focus({ preventScroll: true });
}

const popObserver = typeof ResizeObserver === 'function' ? new ResizeObserver((entries) => {
  if (!charPopOpen) return;
  for (const e of entries) if (e.target === pop.el) { pop.w = e.contentRect.width; pop.h = e.contentRect.height; }
  pop.dirty = true; // the stage or the canvas may have resized too
  placeCharPopover();
}) : null;
if (popObserver) { popObserver.observe(popWrap); popObserver.observe(canvas); }

stage.addEventListener('scroll', () => { if (charPopOpen) { pop.dirty = true; placeCharPopover(); } }, { passive: true });
// a click on the stage beside the floor plan (the canvas has its own handler in control.js) closes it like a click on the floor
stage.addEventListener('click', (e) => { if (e.target !== canvas) closeCharPop(); });
