'use strict';

// ---------- replay of the recent activity ----------
// Plays the log the server sent again on the floor (see replay-logic.js). While it runs the live state messages are ignored (net.js
// applyPending) and the alert is off; stopping it opens the event stream again, which brings the live state back. Local to the page.

const replayBar = document.getElementById('replay-bar');
const replayText = document.getElementById('replay-text');
const replaySpeedBtn = document.getElementById('replay-speed');
const replayItem = document.getElementById('btn-replay');
let replayActive = false, replayTimer = 0, replayIdx = 0, replayEntries = [], replayLive = null, replaySpeed = REPLAY_SPEEDS[1];

function replayShow(text) { replayText.textContent = text; }

function replayApply() {
  const now = Date.now();
  serverState = { ...replayLive, desks: replayDesks(replayLive.desks, replayEntries, replayIdx, now), log: replayEntries.slice(0, replayIdx + 1) };
  renderLog(serverState.log);
  rebuildDesks();
  replayShow('Replay ' + (replayIdx + 1) + ' / ' + replayEntries.length); // the speed is on its own button
}

function replayNext() {
  replayTimer = 0;
  if (!replayActive) return;
  if (replayIdx + 1 >= replayEntries.length) {
    replayShow('Replay selesai');
    replayTimer = setTimeout(stopReplay, 2500);
    return;
  }
  replayIdx++;
  replayApply();
  replayTimer = setTimeout(replayNext, replayIdx + 1 < replayEntries.length ? replayDelay(replayEntries, replayIdx + 1, replaySpeed) : REPLAY_FIRST_MS);
}

function startReplay() {
  if (replayActive) return;
  const log = serverState && Array.isArray(serverState.log) ? serverState.log.filter(Boolean) : [];
  if (log.length < 2) { showToast('Belum ada aktivitas untuk diputar ulang.'); return; }
  replayLive = serverState;
  replayEntries = log;
  replayIdx = 0;
  replayActive = true;
  replayBar.hidden = false;
  replayItem.setAttribute('aria-checked', 'true');
  if (typeof closeAgentCard === 'function') closeAgentCard();
  replayApply();
  replayTimer = setTimeout(replayNext, replayDelay(replayEntries, 1, replaySpeed));
}

function stopReplay() {
  if (!replayActive) return;
  replayActive = false;
  clearTimeout(replayTimer);
  replayTimer = 0;
  replayBar.hidden = true;
  replayItem.setAttribute('aria-checked', 'false');
  serverState = replayLive;
  reconnectStream(); // the new stream sends the live state (and the whole log) at once
}

if (replayItem) {
  replayItem.addEventListener('click', () => (replayActive ? stopReplay() : startReplay()));
  document.getElementById('replay-stop').addEventListener('click', stopReplay);
  replaySpeedBtn.addEventListener('click', () => {
    replaySpeed = REPLAY_SPEEDS[(REPLAY_SPEEDS.indexOf(replaySpeed) + 1) % REPLAY_SPEEDS.length];
    replaySpeedBtn.textContent = replaySpeed + 'x';
    if (replayActive) replayShow('Replay ' + replaySpeed + 'x · ' + (replayIdx + 1) + ' / ' + replayEntries.length);
  });
  replaySpeedBtn.textContent = replaySpeed + 'x';
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && replayActive && !isTypingTarget(document.activeElement)) stopReplay(); });
}
