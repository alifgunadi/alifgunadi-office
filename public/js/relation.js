'use strict';

// ---------- relationship with each character: storage, the chip in the pop-up header, the Status tab summary, the reset item of the gear menu ----------
// The points, tiers and levels are in relation-logic.js. Points are given only when an action was accepted (playAction in interact.js, orderTo in orders.js,
// careForPet in pet-care.js); localStorage is read once here and written only then (never per frame); nothing here draws, sets a timer per frame or reads layout.
// Nothing changes a desk or a status and nothing is sent to the server. Needs core.js, roles.js, relation-logic.js; agent-card.js calls updateRelationChip and renderRelationTop.

const RELATION_KEY = 'alifgunadi-office.relations';
const RELATION_TOP_N = 3;
const RELATION_RESET_ARM_MS = 4000;
const RELATION_RESET_TEXT = 'Reset relationships';

let relationState = relationNew();
try { relationState = relationParse(localStorage.getItem(RELATION_KEY)); } catch { /* storage blocked */ }
let relationDirty = true;      // the Status tab summary must be rebuilt
let relationResetTimer = 0;    // set only while the reset item waits for its second click

const relationChipEl = document.getElementById('agent-pop-rel');
const relationChipText = document.getElementById('agent-pop-rel-text');
const relationTopWrap = document.getElementById('relation-top-wrap');
const relationTopList = document.getElementById('relation-top');
const relationResetBtn = document.getElementById('btn-reset-relations');

const relationPointsOf = (id) => (relationState.e[id] ? relationState.e[id].p : 0);
function relationTierOf(id) { return relationTier(relationPointsOf(id)); }
function relationGreet(id) { return relationGreetScale(relationTierOf(id)); }

function relationSave() {
  try { localStorage.setItem(RELATION_KEY, relationSerialize(relationState)); } catch { /* storage blocked or full: it still counts for this session */ }
}

// An accepted action on a character (a desk id, or 'pet'). Called once per action, never per frame.
function noteRelation(id, kind, actionId) {
  if (!id || id === MAIN_ID || (typeof replayActive !== 'undefined' && replayActive)) return;
  const d = deskMap.get(id);
  if (d && d.placeholder) return; // the "Guest" stand-in is not a real character
  const r = relationAward(relationState, id, kind, actionId, Date.now());
  if (!r.gained) return;
  relationSave();
  relationDirty = true;
  updateRelationChip(id);
  if (r.tierUp && id !== 'pet') announce('Relationship with ' + (roleOf(id).label || id) + ' is now ' + RELATION_TIERS[relationTierOf(id)].label);
  renderRelationTop();
}

function relationLabel(id) {
  const p = relationPointsOf(id);
  return RELATION_TIERS[relationTier(p)].label + ' · Lv ' + relationLevel(p);
}

// The heart, tier and level in the header of the pop-up (text, not only colour).
function updateRelationChip(id) {
  if (!relationChipEl || !id || id !== cardId) return;
  const d = deskMap.get(id);
  relationChipEl.hidden = !d || !!d.placeholder;
  if (relationChipEl.hidden) return;
  const text = relationLabel(id), p = relationPointsOf(id), tier = String(relationTier(p));
  if (relationChipText.textContent !== text) relationChipText.textContent = text;
  if (relationChipEl.dataset.tier !== tier) relationChipEl.dataset.tier = tier;
  const title = 'Relationship with AlifGunadi: ' + text + ', ' + p + ' points';
  if (relationChipEl.title !== title) relationChipEl.title = title;
}

// The best relationships in the Status tab. Rebuilt only after an award or a reset, and only while the tab shows.
function renderRelationTop() {
  if (!relationDirty || !relationTopList || !cardPanel || cardPanel.hidden) return;
  relationDirty = false;
  const top = relationTop(relationState, RELATION_TOP_N, ['pet']);
  relationTopList.textContent = '';
  relationTopWrap.hidden = !top.length;
  for (const t of top) { // the design: "1. Lead UI" and a coloured pill with the heart, tier and level; the points for screen readers
    const li = document.createElement('li');
    const full = roleOf(t.id).label || t.id, plate = plaqueText(t.id, full);
    const name = document.createElement('span'); name.className = 'rel-top-name'; name.textContent = plate;
    const pill = document.createElement('span'); pill.className = 'rel-pill'; pill.dataset.tier = String(t.tier);
    const heart = document.createElement('span'); heart.className = 'rel-heart'; heart.setAttribute('aria-hidden', 'true'); heart.textContent = '\u2665';
    pill.append(heart, RELATION_TIERS[t.tier].label + ' Lv ' + t.level);
    const more = document.createElement('span'); more.className = 'sr-only'; more.textContent = (plate === full ? '' : ', ' + full) + ', ' + t.points + ' points';
    li.append(name, pill, more);
    li.title = full + ': ' + t.points + ' points';
    relationTopList.append(li);
  }
}

function resetRelations() {
  relationState = relationNew();
  try { localStorage.removeItem(RELATION_KEY); } catch { /* storage blocked */ }
  relationDirty = true;
  updateRelationChip(cardId);
  renderRelationTop();
  announce('Relationship progress cleared');
}

function relationDisarmReset() {
  clearTimeout(relationResetTimer);
  relationResetTimer = 0;
  if (relationResetBtn) { relationResetBtn.textContent = RELATION_RESET_TEXT; relationResetBtn.classList.remove('is-armed'); }
}

if (relationResetBtn) {
  relationResetBtn.addEventListener('click', () => {
    if (relationResetTimer) { relationDisarmReset(); resetRelations(); return; }
    relationResetBtn.textContent = 'Sure? Click again';
    relationResetBtn.classList.add('is-armed'); // turns red (app.css), and the gear menu stays open for the second click (responsive.js)
    relationResetTimer = setTimeout(relationDisarmReset, RELATION_RESET_ARM_MS);
  });
}

// Another tab of the office changed or cleared the progress.
window.addEventListener('storage', (e) => {
  if (e.key !== RELATION_KEY && e.key !== null) return;
  relationState = relationParse(e.key === null ? null : e.newValue);
  relationDirty = true;
  updateRelationChip(cardId);
  renderRelationTop();
});
