'use strict';

// ---------- the "Needs attention" strip: every agent that waits for you, one click away ----------
// The blinking "!" over a desk is easy to miss on a big floor, so the waiting desks are also listed here, longest wait first. A chip does the
// same as clicking that desk (opens its pop-up above the character and walks there). Rules: attention-logic.js. Needs net.js (updateAttention is called with every state
// message), agent-card.js, control.js.

const attentionEl = document.getElementById('attention');
const attentionChips = document.getElementById('attention-chips');
let attentionShown = '';

function updateAttention(desks) {
  if (!attentionEl) return;
  const list = attentionList(desks, Date.now()), key = attentionKey(list);
  attentionEl.hidden = list.length === 0;
  const labelOf = (x) => (x.id === MAIN_ID ? 'AlifGunadi' : roleOf(x.id).label || x.id);
  const plateOf = (x) => plaqueText(x.id, labelOf(x)); // the text of the desk's plaque, as the chips of the design
  if (key !== attentionShown) { // rebuild only when the set changes, so a focused chip keeps its focus
    attentionShown = key;
    attentionChips.textContent = '';
    for (const x of list) {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'chip attention-chip'; b.dataset.id = x.id;
      attentionChips.append(b);
    }
    document.getElementById('attention-count').textContent = String(list.length);
    if (list.length && typeof announce === 'function') announce(list.length + (list.length === 1 ? ' agent needs' : ' agents need') + ' attention');
  }
  for (const x of list) { // the clock moves without a new message
    const b = attentionChips.querySelector('button[data-id="' + CSS.escape(x.id) + '"]');
    if (!b) continue;
    const plate = plateOf(x), t = plate + (x.since ? ' · ' + x.since : '');
    if (b.textContent !== t) b.textContent = t;
    const full = plate === labelOf(x) ? plate : plate + ', ' + labelOf(x);
    b.setAttribute('aria-label', full + ' needs attention' + (x.since ? ', waiting ' + x.since : ''));
  }
}

if (attentionEl) {
  attentionChips.addEventListener('click', (e) => {
    const b = e.target.closest ? e.target.closest('button[data-id]') : null;
    if (!b) return;
    commandForDesk(b.dataset.id, e.detail === 0); // detail 0: pressed with the keyboard, so focus goes into the pop-up
  });
  setInterval(() => { if (!document.hidden && typeof desks !== 'undefined') updateAttention(desks); }, 5000);
}
