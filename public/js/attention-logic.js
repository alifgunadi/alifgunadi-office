'use strict';

// ---------- "needs attention": which desks are waiting for the user (pure, no DOM) ----------
// A desk is waiting when its agent asks for an approval or an answer. The strip itself is in attention.js. Uses agoText from agent-detail.js.

// The waiting desks, the one that has waited longest first. `since` is how long, for people ('' when unknown).
function attentionList(desks, now) {
  const list = [];
  for (const d of Array.isArray(desks) ? desks : []) {
    if (!d || typeof d.id !== 'string' || d.status !== 'waiting') continue;
    const at = typeof d.updatedAt === 'number' ? d.updatedAt : NaN;
    list.push({ id: d.id, at, since: isFinite(at) ? agoText(now - at) : '' });
  }
  list.sort((a, b) => (isFinite(a.at) ? a.at : Infinity) - (isFinite(b.at) ? b.at : Infinity) || (a.id < b.id ? -1 : 1));
  return list;
}

// A key that changes when the strip has to be rebuilt (the set of waiting desks), not when only the clock moves.
function attentionKey(list) {
  return list.map((x) => x.id).join('|');
}
