'use strict';

// ---------- the "needs you" alert: when to show it (pure logic, no DOM) ----------
// AlifGunadi's desk goes to "waiting" when an agent needs an approval or an answer. The page then changes the tab title, plays a short
// sound and (when allowed) shows a notification, but the sound and the notification only while the page is not in front of the user.
// The DOM, the sound and the notification are in alert.js.

const ALERT_COOLDOWN_MS = 30000; // at most one sound / notification per this time, so a run of permission prompts does not nag

function alertState() { return { waiting: false, lastNoise: -Infinity }; }

// What the main desk asks for: 'approval', 'input', or null when it is not waiting.
function alertKind(desk) {
  if (!desk || desk.status !== 'waiting') return null;
  return /approval/i.test(String(desk.activity || '')) ? 'approval' : 'input';
}

const ALERT_TITLE = { approval: '(!) Butuh approval', input: '(!) Butuh input' };

// One step. `st` is changed; the result says what to show now:
//   title: text for the tab title or null (the normal title), noise: play the sound and show the notification now.
function alertStep(st, now, { kind, away, enabled }) {
  const on = !!kind && !!enabled;
  const rising = on && !st.waiting;
  st.waiting = on;
  const out = { title: on ? ALERT_TITLE[kind] : null, noise: false };
  if (rising && away && now - st.lastNoise >= ALERT_COOLDOWN_MS) { out.noise = true; st.lastNoise = now; }
  return out;
}
