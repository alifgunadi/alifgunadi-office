'use strict';

// ---------- the "needs you" alert: tab title, short sound, notification, and the on/off item in the gear menu ----------
// The rules are in alert-logic.js. Needs core.js (desks are passed in by net.js through updateAlert).

const ALERT_KEY = 'alifgunadi-office.alert';
const ALERT_BASE_TITLE = document.title;
const alertSt = alertState();
let alertOn = true;
try { alertOn = localStorage.getItem(ALERT_KEY) !== '0'; } catch { /* storage blocked */ }
const alertRadios = [document.getElementById('btn-alert-on'), document.getElementById('btn-alert-off')]; // the On/Off pair of the gear menu
let alertCtx = null;      // AudioContext, made on the first click or key press (browsers refuse sound before that)
let alertLastKind = null;

function alertAway() { return document.hidden || !(document.hasFocus && document.hasFocus()); }

function alertUnlockAudio() {
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    if (!alertCtx) alertCtx = new AC();
    if (alertCtx.state === 'suspended') alertCtx.resume();
  } catch { /* no sound */ }
}
for (const type of ['pointerdown', 'keydown']) document.addEventListener(type, alertUnlockAudio, { passive: true });

// Two soft notes, about 0.4 s in total.
function alertBeep() {
  try {
    if (!alertCtx || alertCtx.state !== 'running') return;
    const t0 = alertCtx.currentTime;
    [[784, 0], [1047, 0.16]].forEach(([freq, at]) => {
      const osc = alertCtx.createOscillator(), gain = alertCtx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, t0 + at);
      gain.gain.exponentialRampToValueAtTime(0.12, t0 + at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + at + 0.22);
      osc.connect(gain).connect(alertCtx.destination);
      osc.start(t0 + at);
      osc.stop(t0 + at + 0.25);
    });
  } catch { /* no sound */ }
}

function alertNotify(kind) {
  try {
    if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
    const n = new Notification(ALERT_TITLE[kind], { body: 'AlifGunadi Office', tag: 'alifgunadi-office-alert' });
    n.onclick = () => { window.focus(); n.close(); };
  } catch { /* notifications not available here */ }
}

// Called with the desks on every state update (net.js).
function updateAlert(desks) {
  if (typeof replayActive !== 'undefined' && replayActive) return; // a replay must not ring or change the title
  const main = desks.find((d) => d.id === MAIN_ID);
  const kind = alertKind(main);
  const r = alertStep(alertSt, Date.now(), { kind, away: alertAway(), enabled: alertOn });
  document.title = r.title || ALERT_BASE_TITLE;
  if (r.noise) { alertBeep(); alertNotify(kind); }
  alertLastKind = kind;
}

function alertRefreshItem() {
  markOnOff(alertRadios, alertOn);
}

alertRefreshItem();
for (const b of alertRadios) {
  if (!b) continue;
  b.addEventListener('click', () => {
    const on = b.dataset.value === 'on';
    if (on === alertOn) return; // the choice that is already on: nothing changes
    alertOn = on;
    try { localStorage.setItem(ALERT_KEY, alertOn ? '1' : '0'); } catch { /* storage blocked */ }
    alertRefreshItem();
    if (alertOn) {
      alertUnlockAudio();
      try { if (typeof Notification !== 'undefined' && Notification.permission === 'default') Notification.requestPermission(); } catch { /* not available */ }
    }
    if (!alertOn) document.title = ALERT_BASE_TITLE;
    else if (alertLastKind) document.title = ALERT_TITLE[alertLastKind];
  });
}
