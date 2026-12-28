'use strict';

// ---------- duel screen DOM: HP and Energy panels, the typing text box, the four-button menu, sub-menus and the result screen ----------
// The markup is in index.html (#battle). Nothing here runs per frame: it reacts to a choice, a key or a timer that lasts one line of text. The text box types a line
// (a click shows it whole), a visually hidden mirror (#battle-sr, aria-live) gets the full line at once. Everything works with the mouse, the keyboard
// (arrows move, Enter/Space chooses, Escape or Backspace goes back, Tab stays inside) and touch (buttons are at least 44px high). Needs battle-text-logic.js, core.js (`reduced`, `announce`).

const BUI_TYPE_MS = 24, BUI_HOLD_MS = 520, BUI_HOLD_REDUCED_MS = 700;
const bui = { el: null, open: false, opener: null, timers: [], typing: null, mode: 'busy', onClose: null, resolveSay: null };

function buiEl(id) { return document.getElementById(id); }
function buiTimer(fn, ms) { const t = setTimeout(() => { bui.timers = bui.timers.filter((x) => x !== t); fn(); }, ms); bui.timers.push(t); return t; }
function buiClearTimers() { for (const t of bui.timers) clearTimeout(t); bui.timers = []; if (bui.typing) { clearInterval(bui.typing.iv); bui.typing = null; } }

function buiPanel(side) { return buiEl(side === 0 ? 'battle-me' : 'battle-foe'); }

// info: { names: [me, foe], levels: [me, foe] }
function battleUiOpen(info, onClose) {
  bui.open = true; bui.onClose = onClose || null; bui.opener = document.activeElement;
  buiEl('battle').hidden = false;
  buiEl('battle-title').textContent = 'Duel: ' + info.names[0] + ' against ' + info.names[1];
  for (const s of [0, 1]) {
    const p = buiPanel(s);
    p.querySelector('.bp-name').textContent = info.names[s];
    p.querySelector('.bp-lv').textContent = 'Lv ' + info.levels[s];
    const e = p.querySelector('.bp-energy');
    e.textContent = '';
    for (let i = 0; i < BATTLE_CONST.ENERGY_MAX; i++) { const pip = document.createElement('span'); pip.className = 'bp-pip'; e.appendChild(pip); }
  }
  buiEl('battle-text').textContent = ''; buiEl('battle-text').classList.remove('is-info');
  buiEl('battle-sr').textContent = '';
  buiEl('battle-result').hidden = true;
  buiHideMenus();
  document.addEventListener('keydown', buiKey, true);
}

function battleUiClose() {
  if (!bui.open) return;
  bui.open = false; buiClearTimers();
  document.removeEventListener('keydown', buiKey, true);
  buiEl('battle').hidden = true;
  buiHideMenus();
  const o = bui.opener; bui.opener = null;
  if (o && o.isConnected && o.focus) o.focus();
}

// hp = [me, foe], max = [me, foe], energy = [me, foe]. With animate false the bar jumps (used for the first fill).
function battleUiSetPanels(hp, max, energy) {
  for (const s of [0, 1]) {
    const p = buiPanel(s), pct = Math.max(0, Math.min(100, Math.round((hp[s] * 100) / max[s])));
    const fill = p.querySelector('.bp-hp-fill'), bar = p.querySelector('.bp-hp');
    fill.style.width = pct + '%';
    fill.classList.toggle('is-mid', pct <= 50 && pct > 20);
    fill.classList.toggle('is-low', pct <= 20);
    bar.setAttribute('aria-valuenow', String(pct));
    bar.setAttribute('aria-label', p.querySelector('.bp-name').textContent + ' HP ' + hp[s] + ' of ' + max[s]);
    const nums = p.querySelector('.bp-nums');
    if (nums) nums.textContent = hp[s] + ' / ' + max[s];
    p.querySelectorAll('.bp-pip').forEach((pip, i) => pip.classList.toggle('is-on', i < energy[s]));
  }
}

// Shows a line in the text box, typing it, and resolves when it has been read. A click on the box shows it at once, a second click goes on.
function battleUiSay(text) {
  const box = buiEl('battle-text');
  buiEl('battle-sr').textContent = text; // the screen reader gets the whole line now
  return new Promise((resolve) => {
    if (!bui.open) { resolve(); return; }
    buiClearTimers();
    const hold = reduced ? BUI_HOLD_REDUCED_MS : BUI_HOLD_MS;
    const finishHold = () => { buiClearTimers(); bui.resolveSay = null; resolve(); };
    const startHold = () => { bui.resolveSay = finishHold; buiTimer(finishHold, hold + (text.length > 40 ? 300 : 0)); };
    if (reduced || !text) { box.textContent = text; startHold(); bui.skip = () => finishHold(); return; }
    let i = 0;
    box.textContent = '';
    const iv = setInterval(() => { i++; box.textContent = text.slice(0, i); if (i >= text.length) { clearInterval(iv); bui.typing = null; startHold(); bui.skip = () => finishHold(); } }, BUI_TYPE_MS);
    bui.typing = { iv };
    bui.skip = () => { clearInterval(iv); bui.typing = null; box.textContent = text; startHold(); bui.skip = () => finishHold(); };
  });
}

function battleUiSetText(text) { buiEl('battle-text').classList.remove('is-info'); buiEl('battle-text').textContent = text; buiEl('battle-sr').textContent = text; }

function buiHideMenus() { buiEl('battle-menu').hidden = true; buiEl('battle-sub').hidden = true; bui.mode = 'busy'; }

function buiFocusFirst(root) {
  const b = root.querySelector('button:not([aria-disabled="true"])') || root.querySelector('button');
  if (b) b.focus();
}

// The player's turn: ctx = { actions (battleActionList), petLines, snackCount, onAction(action) }.
function battleUiPlayerTurn(ctx) {
  bui.ctx = ctx;
  buiShowMenu();
}

function buiShowMenu(focusId) {
  buiEl('battle-sub').hidden = true;
  const menu = buiEl('battle-menu');
  menu.hidden = false; bui.mode = 'menu';
  for (const b of menu.querySelectorAll('.battle-btn')) { b.onclick = () => buiMenuChoose(b.dataset.id); b.removeAttribute('aria-disabled'); }
  battleUiSetText('What will ' + buiPanel(0).querySelector('.bp-name').textContent + ' do?');
  const f = focusId && menu.querySelector('[data-id="' + focusId + '"]');
  if (f) f.focus(); else buiFocusFirst(menu);
}

function buiMenuChoose(id) {
  const c = bui.ctx;
  if (!c) return;
  if (id === 'run') { buiHideMenus(); c.onAction({ type: 'run' }); return; }
  if (id === 'fight') buiShowRows('fight', c.actions.filter((a) => a.action.type === 'skill'), (a) => a.label + '|' + battleSkillRowText(battleSkillById(a.action.skillId)));
  else if (id === 'bag') buiShowRows('bag', c.actions.filter((a) => a.action.type === 'snack'), () => 'Snack|x' + c.snackCount + ' left, heals ' + BATTLE_CONST.SNACK_HEAL_PCT + '% HP');
  else if (id === 'pet') buiShowInfo(c.petLines);
}

function buiBackButton(sub) {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'battle-btn'; b.setAttribute('role', 'menuitem'); b.textContent = 'Back'; b.dataset.back = '1';
  b.onclick = () => buiShowMenu(bui.mode);
  sub.appendChild(b);
}

// A list of rows (skills or the Snack), two beside each other, with Back at the right of them. A row that cannot be chosen says why and stays focusable.
function buiShowRows(mode, rows, textOf) {
  const sub = buiEl('battle-sub');
  buiEl('battle-menu').hidden = true;
  sub.textContent = ''; sub.hidden = false; bui.mode = mode;
  for (const r of rows) {
    const b = document.createElement('button'), t = textOf(r).split('|');
    b.type = 'button'; b.className = 'battle-btn'; b.setAttribute('role', 'menuitem');
    b.textContent = t[0];
    const small = document.createElement('small');
    small.textContent = r.blocked ? r.blocked : t[1];
    b.appendChild(small);
    if (r.blocked) b.setAttribute('aria-disabled', 'true');
    b.onclick = () => {
      if (r.blocked) { battleUiSetText(r.blocked + '.'); return; }
      buiHideMenus(); sub.hidden = true; bui.ctx.onAction(r.action);
    };
    sub.appendChild(b);
  }
  buiBackButton(sub);
  battleUiSetText(mode === 'fight' ? 'Choose a skill.' : 'Choose an item.');
  buiFocusFirst(sub);
}

function buiShowInfo(lines) {
  const sub = buiEl('battle-sub');
  buiEl('battle-menu').hidden = true;
  sub.textContent = ''; sub.hidden = false; bui.mode = 'pet';
  buiBackButton(sub);
  battleUiSetText(lines.join(' | '));
  const box = buiEl('battle-text');
  box.textContent = ''; box.classList.add('is-info'); // two columns, so eight lines fit
  for (const l of lines) { const d = document.createElement('div'); d.textContent = l; box.appendChild(d); }
  buiEl('battle-sr').textContent = lines.join('. ');
  buiFocusFirst(sub);
}

function buiVisibleButtons() {
  const root = !buiEl('battle-result').hidden ? buiEl('battle-result') : !buiEl('battle-sub').hidden ? buiEl('battle-sub') : !buiEl('battle-menu').hidden ? buiEl('battle-menu') : null;
  return root ? [...root.querySelectorAll('button')] : [];
}

// Where an arrow key goes in a sub-menu: the rows 0..back-1 lie two beside each other, Back (the last button) is at the right of them.
function buiSubMove(key, cur, back) {
  if (cur === back) return key === 'ArrowLeft' && back > 0 ? Math.min(1, back - 1) : cur;
  if (key === 'ArrowRight') return cur % 2 === 0 && cur + 1 < back ? cur + 1 : back;
  if (key === 'ArrowLeft') return cur % 2 === 1 ? cur - 1 : cur;
  if (key === 'ArrowDown') return cur + 2 < back ? cur + 2 : cur;
  return cur >= 2 ? cur - 2 : cur;
}

function buiKey(e) {
  if (!bui.open) return;
  e.stopPropagation(); // the page behind the duel screen gets no keys (zoom, camera, lists); the default action of a focused button stays
  const btns = buiVisibleButtons(), cur = btns.indexOf(document.activeElement);
  if (e.key === 'Tab') { // focus stays inside the duel screen
    if (!btns.length) { e.preventDefault(); return; }
    e.preventDefault();
    btns[(cur + (e.shiftKey ? btns.length - 1 : 1)) % btns.length].focus();
    return;
  }
  if ((e.key === ' ' || e.key === 'Enter') && cur < 0 && bui.skip) { e.preventDefault(); bui.skip(); return; }
  if (e.key === 'Escape' || e.key === 'Backspace') {
    e.preventDefault(); e.stopPropagation();
    if (bui.mode === 'fight' || bui.mode === 'bag' || bui.mode === 'pet') { const m = bui.mode; buiShowMenu(m); }
    else if (bui.mode === 'menu') { const run = buiEl('battle-menu').querySelector('[data-id="run"]'); if (run) run.focus(); }
    return;
  }
  if (!btns.length || cur < 0) return;
  const cols = !buiEl('battle-menu').hidden ? 2 : 1, sub = !buiEl('battle-sub').hidden && buiEl('battle-result').hidden;
  let n = cur;
  if (sub && e.key.startsWith('Arrow')) n = buiSubMove(e.key, cur, btns.length - 1);
  else if (e.key === 'ArrowRight') n = cols === 2 ? (cur % 2 === 0 ? cur + 1 : cur) : cur;
  else if (e.key === 'ArrowLeft') n = cols === 2 ? (cur % 2 === 1 ? cur - 1 : cur) : cur;
  else if (e.key === 'ArrowDown') n = Math.min(btns.length - 1, cur + cols);
  else if (e.key === 'ArrowUp') n = Math.max(0, cur - cols);
  else if (/^[1-4]$/.test(e.key) && cols === 1 && btns[Number(e.key) - 1]) n = Number(e.key) - 1;
  else return;
  e.preventDefault();
  if (btns[n]) btns[n].focus();
}

// The result screen: heading, lines, a Close button. onClose runs once.
function battleUiShowResult(heading, lines, onDone) {
  buiHideMenus();
  buiEl('battle-result-title').textContent = heading;
  const ul = buiEl('battle-result-lines');
  ul.textContent = '';
  for (const l of lines) { const li = document.createElement('li'); li.textContent = l; ul.appendChild(li); }
  const res = buiEl('battle-result'), btn = buiEl('battle-result-close');
  res.hidden = false; bui.mode = 'result';
  battleUiSetText(heading);
  buiEl('battle-sr').textContent = heading + '. ' + lines.join('. ');
  btn.onclick = () => { btn.onclick = null; onDone(); };
  btn.focus();
}

// A click on the text box shows the line at once or goes on to the next.
(function buiWire() {
  const t = document.getElementById('battle-text');
  if (t) t.addEventListener('click', () => { if (bui.skip) bui.skip(); });
})();
