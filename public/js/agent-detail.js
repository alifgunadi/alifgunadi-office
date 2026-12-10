'use strict';

// ---------- what the agent card shows (pure logic, no DOM) ----------
// From the log the server sends (newest last, at most 100 entries: { t, desk, status, text }) and the desk ({ status, updatedAt }) of one agent.
// The card itself is in agent-card.js.

const AGENT_CARD_ENTRIES = 8; // activities shown

// "baru saja", "12 dtk", "5 mnt", "2 jam": how long ago (ms), for people.
function agoText(ms) {
  if (!(ms >= 0)) return '';
  const s = Math.floor(ms / 1000);
  if (s < 5) return 'baru saja';
  if (s < 60) return s + ' dtk';
  const m = Math.floor(s / 60);
  if (m < 60) return m + ' mnt';
  return Math.floor(m / 60) + ' jam';
}

// recent: the newest activities of this desk, newest first. counts: over the entries still in the log.
function agentDetail(log, desk, id, now) {
  const mine = (Array.isArray(log) ? log : []).filter((e) => e && e.desk === id);
  const recent = mine.slice(-AGENT_CARD_ENTRIES).reverse().map((e) => ({ t: e.t, ago: agoText(now - e.t), status: e.status, text: String(e.text ?? '') }));
  const failures = mine.filter((e) => /failed$/i.test(String(e.text ?? ''))).length;
  const finished = mine.filter((e) => e.status === 'done').length;
  const status = desk && desk.status ? desk.status : 'idle';
  const since = desk && typeof desk.updatedAt === 'number' ? agoText(now - desk.updatedAt) : '';
  return { id, status, activity: desk && desk.activity ? String(desk.activity) : '', since, recent, counts: { total: mine.length, failures, finished } };
}

// The load shown on the AlifGunadi card: the agents (every desk but his own) that are working out of all the agents at a desk.
function agentLoad(desks) {
  const list = (Array.isArray(desks) ? desks : []).filter((d) => d && d.id !== 'main' && !d.placeholder);
  return { active: list.filter((d) => d.status === 'working').length, total: list.length };
}
