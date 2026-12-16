'use strict';

const connEl = document.getElementById('conn');
const noticeEl = document.getElementById('notice');
const restartBtn = document.getElementById('btn-restart');
const stopBtn = document.getElementById('btn-stop');
let restarting = false;

function setStatus(text, live) {
  connEl.textContent = text;
  connEl.className = live ? 'on' : '';
}

function setButtons(enabled) {
  restartBtn.disabled = !enabled;
  stopBtn.disabled = !enabled;
}

function showNotice(text) {
  noticeEl.textContent = text;
  noticeEl.style.display = text ? 'block' : 'none';
}

async function sendControl(action) {
  setButtons(false);
  let status = 0;
  try {
    const res = await fetch('/control/' + action, { method: 'POST', headers: { 'X-AlifGunadi-Office': '1' } });
    status = res.status;
    if (!res.ok) throw new Error('HTTP ' + res.status);
  } catch (err) {
    console.error('Control request failed', err);
    // 401: tasks are still open and this page has no login (server.js); a restart or an auto-stop ends every login
    showNotice(status === 401 ? 'Tasks are still open, so this needs a login. Open the office through start-office.ps1 or the desktop app, then try again.' : 'Failed to ' + action + ' the server.');
    setButtons(true);
    return false;
  }
  return true;
}

const RESTART_POLL_MS = 500;
const RESTART_TIMEOUT_MS = 15000;

restartBtn.addEventListener('click', async () => {
  if (!(await sendControl('restart'))) return;
  restarting = true;
  halted = true;
  if (source) source.close();
  setStatus('restarting...', false);
  // Poll until the new server answers, then reload to pick up any new index.html.
  const deadline = Date.now() + RESTART_TIMEOUT_MS;
  await new Promise((r) => setTimeout(r, RESTART_POLL_MS));
  while (Date.now() < deadline) {
    try {
      const res = await fetch('/state', { cache: 'no-store' });
      if (res.ok) return location.reload();
    } catch {
      // Server not up yet.
    }
    await new Promise((r) => setTimeout(r, RESTART_POLL_MS));
  }
  setStatus('offline', false);
  showNotice('Restart did not come back. Run start-office.ps1 or open a new Claude Code session, then reload this page.');
});

// On a phone Stop asks first (askStop, responsive.js); everywhere else it acts at once.
stopBtn.addEventListener('click', () => { if (mqPhone.matches) askStop(); else stopServer(); });
async function stopServer() {
  if (!(await sendControl('stop'))) return;
  halted = true;
  source.close();
  setStatus('stopped', false);
  showNotice('Server stopped. It starts again when you open a new Claude Code session or run start-office.ps1. Then reload this page.');
  try { window.close(); } catch { /* a browser tab may refuse; the notice above stays */ } // the desktop window closes itself (CoreWebView2.WindowCloseRequested, MainForm.cs)
}

canvas.addEventListener('pointermove', (e) => {
  const r = canvas.getBoundingClientRect();
  mouse = { x: e.clientX - r.left, y: e.clientY - r.top };
  if (reduced) requestRender();
});
canvas.addEventListener('pointerleave', () => { mouse = null; if (reduced) requestRender(); });

// Messages are kept and applied once per frame, so a burst of events costs one update.
let pendingData = null;
let serverState = null; // the last state the server sent; the desks shown are this plus the status of the tasks in the task store
function applyPending() {
  if (pendingData === null) return;
  if (typeof replayActive !== 'undefined' && replayActive) { pendingData = null; return; } // a replay is on the floor: the live state comes back when it stops (replay.js)
  const data = pendingData;
  pendingData = null;
  try {
    serverState = JSON.parse(data);
    renderLog(Array.isArray(serverState.log) ? serverState.log : []);
    if (applyServerTasks(serverState.tasks)) renderTasks(false);
    else if (session.authed && !Array.isArray(serverState.tasks)) leaveRealMode(); // this stream is not logged in any more
    rebuildDesks();
    updateToday(serverState && serverState.today);
  } catch (err) {
    console.error('Invalid state message', err);
  }
}

// Desks as the server reports them, with the status of a desk replaced while a task of the task store runs on it.
function rebuildDesks() {
  if (!serverState) return;
  try {
    const merged = Object.create(null), now = Date.now();
    for (const [id, d] of Object.entries(serverState.desks || {})) {
      const view = OfficeTasks.deskView(taskStore, id, now);
      merged[id] = view ? { ...d, status: view.status, activity: view.activity } : d;
    }
    desks = orderDesks(merged);
    const prevDeskMap = deskMap;
    deskMap = new Map(desks.map((d) => [d.id, d]));
    noteFlights(prevDeskMap, deskMap); // a paper plane for a desk that starts or finishes work (flights.js)
    noteFailMoods(desks); // a sad face for a while where the work ended on a failure (scene.js)
    // Rebuild the layout only when the set of desks changes; status updates just feed the animation.
    const sig = desks.map((d) => d.id).join('|');
    if (sig !== idSig) { idSig = sig; layoutDirty = true; }
    syncAgents(desks);
    syncAgentList(desks);
    syncFocusChips();
    queueAnnouncements(desks);
    updateChrome(desks);
    updateAlert(desks);
    updateAgentCard();
    if (typeof updateAttention === 'function') updateAttention(desks); // the "Needs attention" strip (attention.js)
    if (typeof duelOnState === 'function') duelOnState(); // work arriving at the desk of the agent he is dueling ends the duel (battle-duel.js)
    if (!desks.length) { ariaKey = ''; canvas.setAttribute('aria-label', 'Office floorplan. No agents yet.'); }
    dirty = true;
  } catch (err) {
    console.error('Invalid state message', err);
  }
}

// EventSource retries by itself while it is CONNECTING, but gives up for good (CLOSED) after an HTTP error.
// Then reconnect with a growing delay; the server sends the full state on every new connection.
let source = null, retryMs = 1000, retryTimer = 0, halted = false;
function connect() {
  retryTimer = 0;
  if (halted) return;
  source = new EventSource('/events');
  source.onopen = () => {
    retryMs = 1000;
    setStatus('connected', true); // the pill of the design
    setButtons(true);
    showNotice('');
  };
  source.onerror = () => {
    if (!restarting && !halted) {
      setStatus('disconnected', false); // the pill of the design; the toast says it tries again
      if (typeof showToast === 'function') showToast('Disconnected, retrying…');
    }
    setButtons(false);
    if (source && source.readyState === EventSource.CLOSED && !halted && !retryTimer) {
      retryTimer = setTimeout(connect, retryMs);
      retryMs = Math.min(retryMs * 2, 30000);
    }
  };
  source.onmessage = (msg) => {
    pendingData = msg.data;
    if (document.hidden || duelCoversOffice) applyPending(); // no animation frames while hidden, but the alert (alert.js) still has to see the new status
    requestRender();
  };
}
connect();

// Start the stream again (after the login made a cookie, so the stream carries the tasks).
function reconnectStream() {
  if (halted) return;
  clearTimeout(retryTimer);
  retryTimer = 0;
  pendingData = null; // a message of the old stream must not be applied
  if (source) source.close();
  connect();
}

initSession();

booted = true;
requestRender();
