'use strict';
// The duel screen in a real page: the trigger, the overlay, keyboard and touch, reduced motion, work arriving (also while the office is not drawn), the saved progress.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
const quick = (page) => val(page, `window.__walkOrig = window.__walkOrig || duelWalkTogether; duelWalkTogether = () => false; true`); // these cases are about the duel itself, not the walk to the arena
const reset = (page) => val(page, `(() => { if (window.__walkOrig) duelWalkTogether = window.__walkOrig; if (duel.phase !== 'idle') { duel.token++; duelExit(); } duelStore = battleStoreNew(); duelCooldown.clear(); try { localStorage.removeItem(BATTLE_STORE_KEY); } catch (e) {} setUserReduce(false); try { localStorage.removeItem(MOTION_KEY); } catch (e) {} return true; })()`);
const inBattle = (page) => page.waitFor(`duel.phase === 'battle' && !document.getElementById('battle-menu').hidden`, 12000);

module.exports = [
  {
    name: 'duel: the Duel tab of the agent pop-up starts a duel and the overlay shows both pets with a four-button menu',
    async run(page) {
      try {
        await quick(page);
        await val(page, `openAgentCard('lead-ui', false); selectCardTab(document.getElementById('acard-tab-duel'), false); true`);
        await page.waitFor(`!document.querySelector('#agent-card-duel button[data-duel]').disabled`);
        assert.ok((await val(page, `document.querySelector('#agent-card-duel .agent-card-duel-note').textContent`)).startsWith('Pixifly'));
        await val(page, `document.querySelector('#agent-card-duel button[data-duel]').click(); true`);
        await inBattle(page);
        assert.equal(await val(page, `document.getElementById('battle').hidden`), false);
        assert.deepEqual(await val(page, `[...document.querySelectorAll('#battle-menu .battle-btn')].map((b) => b.textContent)`), ['SKILL', 'BAG', 'PET', 'RUN']);
        assert.equal(await val(page, `document.querySelector('#battle-foe .bp-name').textContent`), 'Pixifly');
        assert.equal(await val(page, `document.querySelector('#battle-me .bp-name').textContent`), 'Obsidrake');
        assert.equal(await val(page, `document.getElementById('battle').getAttribute('role')`), 'dialog');
        assert.equal(await val(page, `document.getElementById('battle-sr').getAttribute('aria-live')`), 'polite');
        assert.equal(await val(page, `document.querySelector('#battle-me .bp-hp').getAttribute('aria-valuenow')`), '100');
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: the Duel tab is hidden for AlifGunadi and the placeholder guest, and a blocked agent shows its reason',
    async run(page) {
      try {
        await quick(page);
        await val(page, `updateDuelChips('main'); true`);
        assert.equal(await val(page, `document.getElementById('acard-tab-duel').hidden`), true);
        await val(page, `updateDuelChips('guest:tamu'); true`);
        assert.equal(await val(page, `document.getElementById('acard-tab-duel').hidden`), true);
        await page.post({ hook_event_name: 'PreToolUse', session_id: 's-duel-busy', agent_id: 'lead-ux', agent_type: 'lead-ux', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
        await page.waitFor(`duelDeskStatus('lead-ux') === 'working'`);
        assert.equal(await val(page, `duelBlocked('lead-ux')`), 'Busy working');
        assert.equal(await val(page, `duelStart('lead-ux')`), false);
        assert.equal(await val(page, `duelBlocked('guest:tamu')`), 'No pet here');
        assert.equal(await val(page, `duel.phase`), 'idle');
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: keyboard moves between buttons, Enter chooses, Escape goes back, Tab stays inside, and every target is 44px high',
    async run(page) {
      try {
        await quick(page);
        await val(page, `duelStart('lead-business-analyst'); true`);
        await inBattle(page);
        assert.equal(await val(page, `document.activeElement.textContent`), 'SKILL');
        await page.key('ArrowRight'); assert.equal(await val(page, `document.activeElement.textContent`), 'BAG');
        await page.key('ArrowDown'); assert.equal(await val(page, `document.activeElement.textContent`), 'RUN');
        await page.key('ArrowLeft'); assert.equal(await val(page, `document.activeElement.textContent`), 'PET');
        await page.key('ArrowUp'); assert.equal(await val(page, `document.activeElement.textContent`), 'SKILL');
        await page.key('Tab'); await page.key('Tab'); await page.key('Tab'); await page.key('Tab');
        assert.equal(await val(page, `document.activeElement.textContent`), 'SKILL', 'Tab wraps inside the duel screen');
        const h = await val(page, `[...document.querySelectorAll('#battle-menu .battle-btn')].map((b) => b.getBoundingClientRect().height)`);
        assert.ok(h.every((x) => x >= 44), 'menu targets ' + h);
        await page.key('Enter', { text: '\r' });
        await page.waitFor(`!document.getElementById('battle-sub').hidden`);
        const rows = await val(page, `[...document.querySelectorAll('#battle-sub .battle-btn')].map((b) => b.textContent)`);
        assert.ok(rows[0].startsWith('Cinder Flick') && rows[1].startsWith('Magma Resolve') && rows[rows.length - 1].startsWith('Back'), rows.join('|'));
        const sh = await val(page, `[...document.querySelectorAll('#battle-sub .battle-btn')].map((b) => b.getBoundingClientRect().height)`);
        assert.ok(sh.every((x) => x >= 44), 'skill targets ' + sh);
        await page.key('Escape');
        await page.waitFor(`document.getElementById('battle-sub').hidden && !document.getElementById('battle-menu').hidden`);
        assert.equal(await val(page, `document.activeElement.textContent`), 'SKILL');
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: a skill without Energy says why and a locked skill is not offered; BAG shows the Snack and its reason',
    async run(page) {
      try {
        await quick(page);
        await val(page, `duelStart('lead-system-analyst'); true`);
        await inBattle(page);
        await val(page, `duel.d.sides[0].energy = 0; battleUiPlayerTurn({ actions: battleActionList(duel.d, 0), snackCount: 2, petLines: [], onAction: () => {} }); true`);
        await val(page, `document.querySelector('#battle-menu [data-id="fight"]').click(); true`);
        const rows = await val(page, `[...document.querySelectorAll('#battle-sub .battle-btn')].map((b) => [b.textContent, b.getAttribute('aria-disabled')])`);
        assert.ok(rows[1][0].includes('Not enough Energy') && rows[1][1] === 'true', JSON.stringify(rows));
        assert.ok(rows[0][1] === null, 'the free skill stays on');
        assert.equal(rows.length, 3, 'two skills at level 1 and Back');
        await val(page, `document.querySelector('#battle-sub [data-back]').click(); document.querySelector('#battle-menu [data-id="bag"]').click(); true`);
        assert.ok((await val(page, `document.querySelector('#battle-sub .battle-btn').textContent`)).includes('HP is full'));
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: while the overlay is open the office is not drawn, but work arriving still ends the duel as interrupted (0 EXP, record unchanged)',
    async run(page) {
      try {
        await quick(page);
        await val(page, `window.__renders = 0; if (!window.__renderWrapped) { window.__renderWrapped = true; const o = render; render = function (t) { window.__renders++; return o(t); }; } true`);
        await val(page, `duelStart('lead-dba'); true`);
        await inBattle(page);
        await val(page, `window.__renders = 0; true`);
        await page.post({ hook_event_name: 'PreToolUse', session_id: 's-duel-work', agent_id: 'lead-dba', agent_type: 'lead-dba', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
        await page.waitFor(`duel.phase === 'result'`, 6000);
        assert.equal(await val(page, `document.getElementById('battle-result-title').textContent`), 'Lead DBA got called back to work!');
        assert.equal(await val(page, `duelCoversOffice`), true);
        assert.equal(await val(page, `window.__renders`), 0, 'no office frame was drawn');
        assert.equal(await val(page, `JSON.stringify(duelStore.rec)`), '{}');
        assert.equal(await val(page, `duelStore.exp.main || 0`), 0);
        await val(page, `document.getElementById('battle-result-close').click(); true`);
        await page.waitFor(`duel.phase === 'idle' && document.getElementById('battle').hidden`);
        assert.equal(await val(page, `duelCoversOffice`), false);
        await page.waitFor(`window.__renders > 0`, 4000);
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: reduced motion fades in (no flash, no wipe) and the transition lasts at most 1.5 seconds otherwise',
    async run(page) {
      try {
        await quick(page);
        assert.ok(await val(page, `BSCENE_FLASH_MS + BSCENE_WIPE_MS + BSCENE_SLIDE_MS <= 1500`));
        await val(page, `setUserReduce(true); duelStart('lead-ui'); true`);
        assert.equal(await val(page, `document.getElementById('battle-fx').className`), 'battle-fx fx-fade');
        await inBattle(page);
        assert.equal(await val(page, `document.getElementById('battle-fx').className`), 'battle-fx');
        await reset(page);
        await quick(page);
        const t0 = Date.now();
        await val(page, `duelStart('lead-ui'); true`);
        assert.equal(await val(page, `document.getElementById('battle-fx').className`), 'battle-fx fx-flash');
        await page.waitFor(`duel.phase === 'battle'`, 3000);
        assert.ok(Date.now() - t0 < 2500, 'overlay to battle');
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: a whole duel updates and saves progress once at the end, and the agent rests afterwards',
    async run(page) {
      try {
        await quick(page);
        await val(page, `window.__saves = 0; if (!window.__saveWrapped) { window.__saveWrapped = true; const o = duelStoreSave; duelStoreSave = function () { window.__saves++; return o(); }; } window.__saves = 0; duelStart('lead-solution-engineer'); true`);
        await inBattle(page);
        await val(page, `(async () => { let g = 0; while (duel.phase !== 'result' && g++ < 600) { await new Promise((r) => setTimeout(r, 120)); const menu = document.getElementById('battle-menu'), sub = document.getElementById('battle-sub'); if (!sub.hidden) { const b = [...sub.querySelectorAll('button')].find((x) => !x.dataset.back && x.getAttribute('aria-disabled') !== 'true'); if (b) b.click(); else sub.querySelector('[data-back]').click(); } else if (!menu.hidden) menu.querySelector('[data-id="fight"]').click(); else document.getElementById('battle-text').click(); } window.__done = true; })(); true`);
        await page.waitFor(`window.__done === true`, 60000);
        assert.equal(await val(page, `duel.phase`), 'result');
        assert.equal(await val(page, `window.__saves`), 1, 'one save at the end of the duel');
        const blob = await val(page, `JSON.parse(localStorage.getItem(BATTLE_STORE_KEY))`);
        assert.equal(blob.v, 1);
        assert.equal(Object.keys(blob.rec).join(), 'lead-solution-engineer');
        await val(page, `document.getElementById('battle-result-close').click(); true`);
        await page.waitFor(`duel.phase === 'idle'`);
        assert.equal(await val(page, `duelBlocked('lead-solution-engineer')`), 'Resting after a duel');
        assert.equal(await val(page, `document.getElementById('agent-card-duel') !== null`), true);
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: RUN ends as fled and a reload does not bring the duel back',
    async run(page) {
      try {
        await quick(page);
        await val(page, `duelStart('lead-devops'); true`);
        await inBattle(page);
        await val(page, `document.querySelector('#battle-menu [data-id="run"]').click(); true`);
        await page.waitFor(`duel.phase === 'result'`, 8000);
        assert.equal(await val(page, `document.getElementById('battle-result-title').textContent`), 'You got away.');
        assert.equal(await val(page, `duelStore.rec['lead-devops'].f`), 1);
        assert.equal(await val(page, `duelStore.exp.main || 0`), 0);
        assert.equal(await val(page, `localStorage.getItem(BATTLE_STORE_KEY).includes('"f":1')`), true);
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: both walk to their marks on the lounge rug before the battle, and walk back when it is over',
    async run(page) {
      try {
        await val(page, `duelStart('lead-devops'); true`);
        await page.waitFor(`duel.phase === 'approach' || duel.phase === 'walk'`, 3000);
        await page.waitFor(`duel.phase === 'walk'`, 20000);
        await inBattle(page);
        const on = await val(page, `(() => { const a = agents.get('lead-devops'), m = mainAgent(), k = duel.marks; return [Math.hypot(a.x - k.foe[0], a.y - k.foe[1]), Math.hypot(m.x - k.me[0], m.y - k.me[1])]; })()`);
        assert.ok(on[0] <= 14 && on[1] <= 14, 'both stand on their marks: ' + on);
        await val(page, `duel.token++; duelExit(); true`);
        await page.waitFor(`!agents.get('lead-devops').man && !mainAgent().man`, 30000);
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: work arriving while they walk cancels the duel and sends them back without a result',
    async run(page) {
      try {
        await val(page, `duelStart('lead-software-engineer'); true`);
        await page.waitFor(`duel.phase === 'approach' || duel.phase === 'walk'`, 3000);
        await page.post({ hook_event_name: 'PreToolUse', session_id: 's-duel-walk', agent_id: 'lead-software-engineer', agent_type: 'lead-software-engineer', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
        await page.waitFor(`duel.phase === 'idle'`, 3000);
        assert.equal(await val(page, `JSON.stringify(duelStore.rec['lead-software-engineer'] || null)`), 'null');
        assert.equal(await val(page, `document.getElementById('battle').hidden`), true);
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: the Status tab lists the record after a duel, only rebuilt when something changed, and the intro names the agent',
    async run(page) {
      try {
        await quick(page);
        assert.equal(await val(page, `battleIntroText('Lead UI')`), 'Lead UI is up for a duel!');
        await val(page, `selectTab(document.getElementById('tab-status')); duelBoardDirty = true; renderDuelBoard(); true`);
        assert.equal(await val(page, `document.getElementById('duel-board-wrap').hidden`), true);
        await val(page, `duelStart('lead-devops'); true`);
        await inBattle(page);
        await val(page, `document.querySelector('#battle-menu [data-id="run"]').click(); true`);
        await page.waitFor(`duel.phase === 'result'`, 8000);
        assert.equal(await val(page, `document.getElementById('duel-board-wrap').hidden`), false);
        assert.match(await val(page, `document.querySelector('#duel-board li').textContent`), /0W 0L 0D 1F$/);
        await val(page, `window.__li = document.querySelector('#duel-board li'); updateAgentCard(); true`);
        assert.equal(await val(page, `window.__li === document.querySelector('#duel-board li')`), true, 'not rebuilt without a change');
      } finally { await reset(page); }
    },
  },
  {
    name: 'duel: on a phone (upright and on its side) the panels, the text box and the menu do not cover each other, every button is 44px, and the side sheet stays behind',
    async run(page) {
      try {
        await quick(page);
        for (const [w, h] of [[390, 800], [844, 390], [768, 1024]]) {
          await page.viewport(w, h, { touch: true });
          await val(page, `duelStart('lead-devops'); true`);
          await inBattle(page);
          const r = await val(page, `(() => {
            const box = (q) => { const e = document.querySelector(q), b = e.getBoundingClientRect(); return { x0: b.left, y0: b.top, x1: b.right, y1: b.bottom }; };
            const hit = (a, b) => a.x0 < b.x1 - 1 && b.x0 < a.x1 - 1 && a.y0 < b.y1 - 1 && b.y0 < a.y1 - 1;
            const foe = box('.battle-panel--foe'), me = box('.battle-panel--me'), text = box('.battle-text'), menu = box('.battle-menu');
            const small = [...document.querySelectorAll('#battle-menu button')].filter((b) => b.getBoundingClientRect().height < 44).length;
            const top = document.elementFromPoint((menu.x0 + menu.x1) / 2, (menu.y0 + menu.y1) / 2);
            return { overlaps: [hit(foe, me), hit(foe, text), hit(me, text), hit(foe, menu), hit(me, menu), hit(text, menu)], small, menuOnTop: !!top.closest('#battle-menu'), inside: menu.x1 <= innerWidth + 1 && menu.y1 <= innerHeight + 1 && text.x1 <= innerWidth + 1 };
          })()`);
          assert.deepEqual(r.overlaps, [false, false, false, false, false, false], w + 'x' + h + ' overlaps');
          assert.equal(r.small, 0, w + 'x' + h + ' small buttons');
          assert.equal(r.menuOnTop, true, w + 'x' + h + ' the menu is the topmost');
          assert.equal(r.inside, true, w + 'x' + h + ' inside the screen');
          await reset(page); await quick(page);
        }
      } finally { await page.viewport(1440, 900, { touch: false }); await reset(page); }
    },
  },
  {
    name: 'duel: the screen fills the window and the canvas follows its size, and no menu changes the height of the bar below it',
    async run(page) {
      const fit = () => val(page, `(() => { const f = document.getElementById('battle-frame').getBoundingClientRect(), s = document.getElementById('battle-scene'), c = document.getElementById('battle-canvas'); return { frame: [f.left, f.top, f.width - innerWidth, f.height - innerHeight].map(Math.round), canvas: [c.width - Math.round(s.clientWidth * bscene.view.k), c.height - Math.round(s.clientHeight * bscene.view.k)] }; })()`);
      const want = { frame: [0, 0, 0, 0], canvas: [0, 0] };
      try {
        await quick(page);
        await val(page, `duelStart('lead-ui'); true`);
        await inBattle(page);
        assert.deepEqual(await fit(), want);
        for (const [w, h] of [[1920, 1080], [390, 800], [844, 390]]) {
          await page.viewport(w, h);
          assert.deepEqual(await fit(), want, w + 'x' + h + ' after a resize');
          const bar = `document.getElementById('battle-bottom').getBoundingClientRect().height`, h0 = await val(page, bar);
          await val(page, `battleUiPlayerTurn({ actions: BATTLE_PETS[0].moves.map((m) => ({ action: { type: 'skill', skillId: m.skillId }, label: battleSkillById(m.skillId).name, blocked: '' })).concat({ action: { type: 'snack' }, label: 'Snack', blocked: '' }), snackCount: 2, petLines: battleInfoLines(BATTLE_PETS[0], 1, 0), onAction: () => {} }); true`);
          for (const id of ['fight', 'bag', 'pet']) {
            await val(page, `document.querySelector('#battle-menu [data-id="${id}"]').click(); true`);
            const r = await val(page, `(() => { const t = document.getElementById('battle-text'); return { bar: ${bar}, small: [...document.querySelectorAll('#battle-sub button')].filter((b) => b.getBoundingClientRect().height < 44).length, scrolls: t.scrollHeight > t.clientHeight + 1 }; })()`);
            assert.deepEqual(r, { bar: h0, small: 0, scrolls: false }, w + 'x' + h + ' ' + id);
            await val(page, `document.querySelector('#battle-sub [data-back]').click(); true`);
          }
        }
        await reset(page);
        assert.equal(await val(page, `battleArtCache.size === 0 && bscene.observer === null`), true, 'nothing is kept after the duel');
      } finally { await page.viewport(1440, 900, { touch: false }); await reset(page); }
    },
  },
  {
    name: 'duel: an error in the middle of a turn ends the duel as cancelled and gives the office back',
    async run(page) {
      try {
        await quick(page);
        await val(page, `window.__ai = battleAiChoose; battleAiChoose = () => { throw new Error('boom'); }; duelStart('lead-devops'); true`);
        await inBattle(page);
        await val(page, `document.querySelector('#battle-menu [data-id="run"]').click(); true`);
        await page.waitFor(`duel.phase === 'result'`, 5000);
        assert.equal(await val(page, `document.getElementById('battle-result-title').textContent`), 'Duel cancelled.');
        await val(page, `document.getElementById('battle-result-close').click(); true`);
        assert.equal(await val(page, `duel.phase === 'idle' && duelCoversOffice === false && document.getElementById('battle').hidden`), true);
      } finally { await val(page, `if (window.__ai) battleAiChoose = window.__ai; true`); await reset(page); }
    },
  },
  {
    name: 'duel: a failed save is said on the result screen, and keys do not reach the page behind the duel',
    async run(page) {
      try {
        await quick(page);
        await val(page, `window.__sv = duelStoreSave; duelStoreSave = () => false; window.__keys = 0; window.__kl = () => { window.__keys++; }; document.addEventListener('keydown', window.__kl); duelStart('lead-devops'); true`);
        await inBattle(page);
        await page.key('ArrowRight');
        assert.equal(await val(page, `window.__keys`), 0, 'the page behind gets no keys');
        await val(page, `document.querySelector('#battle-menu [data-id="run"]').click(); true`);
        await page.waitFor(`duel.phase === 'result'`, 8000);
        assert.ok((await val(page, `document.getElementById('battle-result-lines').textContent`)).includes('Progress could not be saved.'));
      } finally { await val(page, `if (window.__sv) duelStoreSave = window.__sv; document.removeEventListener('keydown', window.__kl); true`); await reset(page); }
    },
  },
];
