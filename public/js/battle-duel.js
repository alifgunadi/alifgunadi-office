'use strict';

// ---------- the duel: one state machine, one cancel point, the saved progress, the "Duel" tab of the agent pop-up ----------
// Phases: idle -> (approach -> walk) -> transition -> battle -> result -> exit -> idle. Everything that can stop a duel (work arriving at the agent's desk, the dragon
// boarded, an order, the dragon resting, a replay, a rebuilt floor) goes through duelCancel(); nothing else ends a duel early. While the overlay is open only the
// drawing of the office stops (duelCoversOffice, scene.js): state messages are still applied (net.js), so work arriving is seen at once, also in a hidden tab.
// A duel never changes a desk status and nothing is sent to the server. Needs the battle-* scripts, battle-scene.js, battle-ui.js, agents.js, orders.js, replay.js.

const DUEL_WATCH_MS = 500;
const duel = { phase: 'idle', agentId: '', d: null, levels: [1, 1], token: 0, layoutKey: '', watch: 0, decided: false, names: ['', ''], opener: null, rideAtStart: false, fromKeyboard: false, marks: null, phaseAt: 0 };
const duelCooldown = new Map(); // agent id -> when its last duel ended (memory only)
let duelStore = null, duelSaveWarned = false;

function duelStoreLoad() {
  let text = null;
  try { text = localStorage.getItem(BATTLE_STORE_KEY); } catch (e) { text = null; }
  duelStore = battleStoreParse(text);
}
let duelBoardDirty = true; // the record in the Status tab must be rebuilt (only after a duel ended, and only while that tab shows)
const DUEL_BOARD_N = 5;
function renderDuelBoard() {
  const wrap = document.getElementById('duel-board-wrap'), list = document.getElementById('duel-board'), panel = document.getElementById('panel-status');
  if (!duelBoardDirty || !wrap || !list || !panel || panel.hidden) return;
  duelBoardDirty = false;
  const rows = battleLeaderboard(duelStore, DUEL_BOARD_N);
  list.textContent = '';
  wrap.hidden = !rows.length;
  document.getElementById('duel-board-streak').textContent = rows.length ? 'Win streak ' + duelStore.streak.cur + ' (best ' + duelStore.streak.best + ')' : '';
  for (const r of rows) {
    const li = document.createElement('li');
    const name = document.createElement('span'); name.className = 'rel-top-name'; name.textContent = duelAgentName(r.id);
    const pill = document.createElement('span'); pill.className = 'rel-pill'; pill.textContent = battleRecordText(r);
    li.title = duelAgentName(r.id) + ': ' + battleRecordText(r);
    li.append(name, pill);
    list.append(li);
  }
}

function duelStoreSave() {
  try { localStorage.setItem(BATTLE_STORE_KEY, battleStoreSerialize(duelStore)); } catch (e) {
    if (!duelSaveWarned) { duelSaveWarned = true; showToast('Duel progress could not be saved'); }
    return false;
  }
  return true;
}
duelStoreLoad();

const duelAgentName = (id) => (typeof roleOf === 'function' && roleOf(id) ? roleOf(id).label : id);
const duelDeskStatus = (id) => { const a = agents.get(id); return a ? statusOf(a) : (deskMap.get(id) || {}).status || 'idle'; };

// Why a duel with this agent cannot start now ('' when it can).
function duelBlocked(agentId) {
  const last = duelCooldown.get(agentId);
  return battleBlockedReason({
    isGuest: agentId === MAIN_ID || !battlePetByOwner(agentId),
    status: duelDeskStatus(agentId),
    active: duel.phase !== 'idle',
    cooldownLeft: last === undefined ? 0 : BATTLE_CONST.BATTLE_COOLDOWN_MS - (performance.now() - last),
    replay: typeof replayActive !== 'undefined' && replayActive,
    dragonResting: !!pet.rest,
  });
}

// He challenges an agent. Returns false when refused (the reason is shown). A double click starts only one duel.
function duelStart(agentId) {
  const why = duelBlocked(agentId);
  if (why) { showToast(why); return false; }
  if (battleStoreSync(duelStore, agentId)) duelStoreSave(); // Rival Sync is kept even when the duel is cancelled
  const owner = battlePetById(BATTLE_PLAYER_PET_ID).ownerId;
  duel.agentId = agentId;
  duel.levels = [battleStoreLevel(duelStore, owner), battleStoreLevel(duelStore, agentId)];
  duel.names = [battlePetById(BATTLE_PLAYER_PET_ID).name, battlePetByOwner(agentId).name];
  duel.decided = false; duel.token++;
  duel.layoutKey = layout ? layoutKey(layout) : '';
  duel.rideAtStart = !!pet.ride; // the dragon carries him by itself whenever he moves, so only boarding after the start counts
  duel.opener = document.activeElement;
  duel.fromKeyboard = !!(duel.opener && duel.opener.matches && duel.opener.matches(':focus-visible'));
  closeAgentCard();
  duelBeginWatch();
  if (typeof duelWalkTogether === 'function' && duelWalkTogether(agentId)) return true; // approach and walk to the arena (duel-walk.js), which ends in duelEnterTransition()
  duelEnterTransition();
  return true;
}

function duelBeginWatch() {
  clearInterval(duel.watch);
  duel.watch = setInterval(duelWatch, DUEL_WATCH_MS);
}

function duelRandomSeed() {
  const a = new Uint32Array(1);
  crypto.getRandomValues(a);
  return a[0];
}

function duelEnterTransition() {
  if (duel.phase === 'transition' || duel.phase === 'battle') return;
  duel.phase = 'transition';
  const token = duel.token;
  const agentPet = battlePetByOwner(duel.agentId), mePet = battlePetById(BATTLE_PLAYER_PET_ID);
  duel.d = battleDuelNew({ playerPet: mePet, playerLevel: duel.levels[0], oppPet: agentPet, oppLevel: duel.levels[1], seed: duelRandomSeed() });
  duelCoversOffice = true;
  if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
  battleUiOpen({ names: duel.names, levels: duel.levels }, null);
  battleSceneOpen(mePet.id, agentPet.id);
  duelRefreshPanels();
  battleSceneTransitionIn(() => { if (token === duel.token) duelIntro(); });
}

function duelRefreshPanels() {
  const d = duel.d;
  battleUiSetPanels([d.sides[0].hp, d.sides[1].hp], [d.sides[0].stats.maxHp, d.sides[1].stats.maxHp], [d.sides[0].energy, d.sides[1].energy]);
}

// Something threw in the middle of a duel: end it as cancelled so the office never stays covered (the toast would be hidden behind the screen).
function duelFail(token) {
  if (token !== duel.token || duel.phase === 'idle' || duel.phase === 'exit') return;
  try { duelCancel('error'); } catch (e) { /* fall through to the plain exit */ }
  if (duel.phase !== 'result' || !duelHasResultScreen()) duelExit();
}
const duelHasResultScreen = () => !document.getElementById('battle-result').hidden;

async function duelIntro() {
  const token = duel.token;
  duel.phase = 'battle';
  try {
    await battleUiSay(battleIntroText(duelAgentName(duel.agentId)));
    if (token !== duel.token) return;
    await battleUiSay('Go, ' + duel.names[0] + '!');
    if (token !== duel.token) return;
    duelPlayerTurn();
  } catch (e) { duelFail(token); }
}

function duelPlayerTurn() {
  const d = duel.d, owner = battlePetById(BATTLE_PLAYER_PET_ID).ownerId;
  battleUiPlayerTurn({
    actions: battleActionList(d, 0),
    snackCount: d.sides[0].snacks,
    petLines: battleInfoLines(d.sides[0].pet, duel.levels[0], battleStoreExp(duelStore, owner)),
    onAction: (action) => duelPlay(action),
  });
}

// One turn: the engine decides everything, then the steps are played in order (animation and text together, then the numbers).
async function duelPlay(action) {
  const token = duel.token, d = duel.d;
  try {
    const events = battleResolveTurn(d, [action, battleAiChoose(d, 1)]);
    for (const st of battleStepsFor(events, duel.names)) {
      await Promise.all([new Promise((res) => battleSceneAnim(st.anim, res)), st.text ? battleUiSay(st.text) : Promise.resolve()]);
      if (token !== duel.token) return;
      battleUiSetPanels([st.hp[0], st.hp[1]], [d.sides[0].stats.maxHp, d.sides[1].stats.maxHp], [st.energy[0], st.energy[1]]);
    }
    if (token !== duel.token) return;
    if (d.over) duelResult(d.result, '');
    else duelPlayerTurn();
  } catch (e) { duelFail(token); }
}

// The duel is decided (or cancelled): apply EXP and the record once, save, show the result.
function duelResult(result, why) {
  if (duel.decided) return;
  duel.decided = true; duel.phase = 'result';
  const res = battleStoreFinish(duelStore, { agentId: duel.agentId, result, playerLevel: duel.levels[0], oppLevel: duel.levels[1], now: Date.now() });
  const saved = duelStoreSave();
  duelBoardDirty = true; renderDuelBoard();
  if (result !== 'interrupted') duelCooldown.set(duel.agentId, performance.now());
  const heading = result === 'interrupted' && why !== 'work' ? 'Duel cancelled.' : battleResultHeading(result, duelAgentName(duel.agentId));
  const lines = battleResultLines(res, duel.names);
  if (!saved) lines.push('Progress could not be saved.'); // a toast would be hidden behind this screen
  announce(heading);
  battleUiShowResult(heading, lines, duelExit);
}

// The overlay closes and the office comes back; the duel object is reset.
function duelExit() {
  duel.token++;
  duel.phase = 'exit';
  clearInterval(duel.watch); duel.watch = 0;
  if (typeof duelWalkFinish === 'function') duelWalkFinish(duel.agentId);
  battleUiClose();
  battleSceneClose();
  duelCoversOffice = false;
  duelRestoreFocus();
  lastT = 0;
  duel.phase = 'idle'; duel.d = null; duel.agentId = '';
  requestRender();
}

// The opener of the duel (a button of the agent card) is hidden by now: after a keyboard start the focus goes to that agent in the keyboard list, not to the page.
function duelRestoreFocus() {
  const ae = document.activeElement;
  if (!duel.fromKeyboard || (ae && ae !== document.body && ae.isConnected)) return;
  const li = [...document.querySelectorAll('#agent-list [data-id]')].find((e) => e.dataset.id === duel.agentId);
  if (li && li.focus) li.focus();
}

// The single cancel point. reason: 'work' | 'dragon' | 'order' | 'rest' | 'replay' | 'layout' | 'error'. Before the battle starts it only walks back; during it the duel
// ends as interrupted (0 EXP, the record unchanged); once the result is shown it is left as it is.
function duelCancel(reason) {
  if (duel.phase === 'idle' || duel.phase === 'exit' || duel.phase === 'result') return;
  duel.token++;
  if (duel.phase === 'approach' || duel.phase === 'walk') {
    clearInterval(duel.watch); duel.watch = 0;
    if (typeof duelWalkCancel === 'function') duelWalkCancel(duel.agentId);
    const name = duelAgentName(duel.agentId);
    duel.phase = 'idle'; duel.d = null; duel.agentId = '';
    showToast(reason === 'work' ? name + ' got called back to work!' : 'Duel cancelled.');
    requestRender();
    return;
  }
  battleSceneStop();
  duelResult('interrupted', reason);
}

// Checked every DUEL_WATCH_MS while a duel is on, and right after each state message (net.js).
function duelWatch() {
  if (duel.phase === 'idle' || duel.phase === 'exit' || duel.phase === 'result') return;
  const id = duel.agentId, a = agents.get(id), st = duelDeskStatus(id);
  if (st === 'working' || st === 'waiting') return duelCancel('work');
  if (pet.ride && !duel.rideAtStart && (duel.phase === 'transition' || duel.phase === 'battle')) return duelCancel('dragon');
  if (pet.rest) return duelCancel('rest');
  if (typeof replayActive !== 'undefined' && replayActive) return duelCancel('replay');
  if (a && (duel.phase === 'transition' || duel.phase === 'battle') && (a.order || (a.man && !a.man.duel))) return duelCancel('order');
  if ((duel.phase === 'approach' || duel.phase === 'walk') && layout && layoutKey(layout) !== duel.layoutKey) return duelCancel('layout');
  if ((duel.phase === 'approach' || duel.phase === 'walk') && typeof duelWalkTick === 'function') duelWalkTick();
}
function duelOnState() { if (duel.phase !== 'idle') duelWatch(); }
function duelOnOrder(id) { if (duel.phase !== 'idle' && id === duel.agentId && !(agents.get(id) && agents.get(id).man && agents.get(id).man.duel)) duelCancel('order'); }

// The "Duel" tab of the agent pop-up: one button and the reason it is off. Built once, switched by agent-card.js (updateDuelChips).
function updateDuelChips(id) {
  const root = document.getElementById('agent-card-duel'), tab = document.getElementById('acard-tab-duel');
  if (!root || !tab) return;
  const canDuel = id !== MAIN_ID && !!battlePetByOwner(id);
  tab.hidden = !canDuel;
  if (!canDuel) { if (tab.getAttribute('aria-selected') === 'true') selectCardTab(document.getElementById('acard-tab-emotes'), false); return; }
  const b = root.querySelector('button[data-duel]'), note = root.querySelector('.agent-card-duel-note');
  const why = duelBlocked(id), pn = battlePetByOwner(id).name, lv = battleStoreLevel(duelStore, id);
  b.disabled = !!why; b.title = why;
  b.setAttribute('aria-label', 'Challenge ' + pn + ' to a duel' + (why ? ' (' + why + ')' : ''));
  note.textContent = why ? why : pn + ' (' + battlePetByOwner(id).elements.map((e) => BATTLE_ELEMENT_LABELS[e]).join(' + ') + ', Lv ' + lv + ')';
}

(function buildDuelChips() {
  const root = document.getElementById('agent-card-duel');
  if (!root) return;
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'chip'; b.dataset.duel = '1'; b.textContent = 'Challenge to a duel';
  const note = document.createElement('span');
  note.className = 'agent-card-duel-note';
  root.append(b, note);
  b.addEventListener('click', () => { if (!b.disabled && cardId) duelStart(cardId); });
})();
