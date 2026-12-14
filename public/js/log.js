'use strict';

const logEl = document.getElementById('log');
const activityEmptyEl = document.getElementById('activity-empty');
const activityPanelEl = document.getElementById('panel-activity');
const logKey = (e) => (e ? e.t + '|' + e.desk + '|' + e.text : '');
let lastLogKey = '';
// New entries grow in on top and push the others down (app.css #log li.is-new), but only a few at a time, while the list shows and sits at
// its top: a rebuild, a burst or a hidden list just shows the result. The class goes when the animation ends, so a later tab switch does not
// replay it (one cut short by a switch plays once more when the tab comes back).
const LOG_ANIM_MAX = 3;
logEl.addEventListener('animationend', (e) => e.target.classList.remove('is-new'));
function renderLog(entries) {
  // The server sends the whole log each time, but normally only a few entries are new (oldest first).
  // Add just those on top and trim the tail; rebuild only when the previous newest entry is not found.
  entries = entries.filter(Boolean);
  activityEmptyEl.hidden = entries.length > 0; // an empty log says so instead of leaving a blank panel
  const newest = logKey(entries[entries.length - 1]);
  if (newest === lastLogKey && logEl.childElementCount === entries.length) return;
  let from = 0;
  let incremental = false;
  if (lastLogKey) {
    for (let i = entries.length - 1; i >= 0; i--) {
      if (logKey(entries[i]) === lastLogKey) { from = i + 1; incremental = true; break; }
    }
  }
  if (!incremental) logEl.textContent = '';
  lastLogKey = newest;
  const animate = incremental && entries.length - from <= LOG_ANIM_MAX && !activityPanelEl.hidden && logEl.scrollTop < 1; // reduced motion: a fade only (app.css)
  for (const e of entries.slice(from)) {
    const role = roleOf(e.desk);
    const li = document.createElement('li');
    if (animate) li.className = 'is-new';
    const time = document.createElement('span');
    time.className = 'time';
    const at = new Date(e.t), two = (n) => String(n).padStart(2, '0');
    time.textContent = two(at.getHours()) + ':' + two(at.getMinutes()) + ':' + two(at.getSeconds()); // 14:32:08, as the design
    const who = document.createElement('span');
    who.className = 'who';
    who.style.borderLeftColor = role.color;
    who.textContent = role.label || 'Unknown';
    const text = document.createElement('span');
    text.className = 'text';
    text.textContent = String(e.text ?? '');
    li.append(time, who, text);
    logEl.prepend(li);
  }
  while (logEl.childElementCount > entries.length) logEl.lastElementChild.remove();
}

// "Today": the day's counts from the server (activities, failures, desks that worked). Hidden when the server sends none (an older server)
// or when nothing has happened today. The numbers are clamped, since they come from the network.
const todayEl = document.getElementById('today');
function updateToday(t) {
  if (!todayEl) return;
  const n = (v) => Math.max(0, Math.min(999999, Math.floor(Number(v)) || 0));
  const act = t ? n(t.activities) : 0;
  if (!act) { todayEl.hidden = true; return; }
  const text = 'Today: ' + act + (act === 1 ? ' activity, ' : ' activities, ') + n(t.failures) + ' failed, ' + n(t.desks) + ' active ' + (n(t.desks) === 1 ? 'agent' : 'agents');
  if (todayEl.textContent !== text) todayEl.textContent = text;
  todayEl.hidden = false;
}
