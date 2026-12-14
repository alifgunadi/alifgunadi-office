'use strict';
// The agent cards: a click on a desk opens the pop-up with the actions above that character (#agent-pop, popover.js) and unfolds its row in the Status tab
// (without bringing the tab forward); the close button or Escape closes it. Nothing for AlifGunadi himself.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
const clickDesk = (page, id) => val(page, `(() => { const p = layout.byId.get('${id}'), f = deskFront(p), s = pj(f[0], f[1] - 20 * p.k, 20), r = canvas.getBoundingClientRect(); const ev = new MouseEvent('click', { clientX: r.left + s[0] * sc, clientY: r.top + s[1] * sc, bubbles: true }); canvas.dispatchEvent(ev); return true; })()`);

module.exports = [
  {
    name: 'agent card: a click on a desk opens the pop-up above that agent (no tab switch), its row lists the activities, and it closes with the button',
    async run(page) {
      await page.post({ hook_event_name: 'SubagentStart', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'PreToolUse', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
      await page.waitFor(`deskMap.get('lead-qa') && deskMap.get('lead-qa').status === 'working' && layout.byId.get('lead-qa')`);
      assert.equal(await val(page, `document.getElementById('agent-pop').hidden`), true);
      await val(page, `selectTab(document.getElementById('tab-activity'), false); true`);
      const tabBefore = await val(page, `document.querySelector('.tab[aria-selected="true"]').id`);
      await clickDesk(page, 'lead-qa');
      await page.waitFor(`!document.getElementById('agent-pop').hidden`);
      assert.match(await val(page, `document.getElementById('agent-pop-title').textContent`), /QA/);
      assert.equal(await val(page, `document.querySelector('.tab[aria-selected="true"]').id`), tabBefore, 'no tab comes forward');
      assert.equal(await val(page, `document.getElementById('agent-pop').classList.contains('is-unplaced')`), false, 'it has a place above the character');
      await val(page, `selectTab(document.getElementById('tab-status'), false); true`); // the row of the open card unfolds in the Status list
      assert.match(await val(page, `document.querySelector('.agent-row.is-open .agent-row-name').textContent`), /QA/);
      assert.ok(Number(await val(page, `document.querySelectorAll('.agent-row.is-open .agent-card-log li').length`)) >= 1);
      assert.equal(await val(page, `!!document.querySelector('.agent-row #agent-card-actions')`), false, 'the actions are not in the list');
      await val(page, `document.querySelector('.agent-row.is-open .agent-row-go').click(); true`);
      assert.equal(await val(page, `document.getElementById('agent-pop').contains(document.activeElement)`), true, '"Open interaction" takes the focus into the pop-up');
      await val(page, `document.getElementById('agent-pop-close').click(); true`);
      assert.equal(await val(page, `document.getElementById('agent-pop').hidden`), true);
      assert.equal(await val(page, `!!document.querySelector('.agent-row.is-open')`), false);
      await page.post({ hook_event_name: 'SubagentStop', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-card' }); // nobody keeps working for the tests that follow
    },
  },
  {
    name: 'social actions: the pop-up has the buttons (none on his own desk) and an action makes the agent answer',
    async run(page) {
      await val(page, `openAgentCard('lead-qa'); true`);
      assert.equal(await val(page, `!!document.querySelector('#agent-pop:not([hidden]) #agent-card-actions')`), true);
      assert.equal(Number(await val(page, `document.querySelectorAll('#agent-card-actions button[data-action]').length`)), Number(await val(page, `INTERACT_EMOTES.length + INTERACT_TOPICS.length`)), 'one chip per emote and per question');
      await val(page, `playAction('lead-qa', 'wave'); true`);
      assert.equal(await val(page, `emotes.has('lead-qa') && emotes.has(MAIN_ID)`), true);
      assert.ok(String(await val(page, `emotes.get('lead-qa').text`)).length > 0);
      await val(page, `openAgentCard(MAIN_ID); true`);
      assert.equal(await val(page, `document.getElementById('agent-pop').hidden`), true, 'nobody waves at himself');
      await val(page, `closeAgentCard(); true`);
    },
  },
  {
    name: 'orders: an idle character can be sent to the CEO room and back, one with work cannot be sent',
    async run(page) {
      await val(page, `openAgentCard('lead-security'); true`);
      assert.equal(Number(await val(page, `document.querySelectorAll('#agent-card-orders button[data-order]').length`)), 4);
      assert.equal(await val(page, `document.querySelector('#agent-card-orders [data-order="ceo"]').disabled`), false);
      assert.equal(await val(page, `document.querySelector('#agent-card-orders [data-order="back"]').disabled`), true, 'nowhere to come back from yet');
      assert.equal(await val(page, `orderTo('lead-security', 'ceo')`), true);
      assert.equal(await val(page, `!!agents.get('lead-security').man`), true);
      await val(page, `updateOrderChips('lead-security'); true`);
      assert.equal(await val(page, `document.querySelector('#agent-card-orders [data-order="back"]').disabled`), false);
      assert.equal(await val(page, `orderTo('lead-security', 'back')`), true);
      await val(page, `(() => { const a = agents.get('lead-security'); a.man = null; a.s = 0; a.order = null; return true; })()`); // leave no character on the floor for the next tests
      await page.post({ hook_event_name: 'SubagentStart', session_id: 's-order', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.waitFor(`deskMap.get('lead-qa') && deskMap.get('lead-qa').status === 'working'`);
      assert.equal(await val(page, `orderTo('lead-qa', 'lounge')`), false, 'it has work');
      await page.post({ hook_event_name: 'SubagentStop', session_id: 's-order', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-order' });
      await val(page, `closeAgentCard(); true`);
    },
  },
  {
    name: 'agent card: Escape closes it',
    async run(page) {
      await val(page, `openAgentCard('lead-qa'); true`);
      assert.equal(await val(page, `document.getElementById('agent-pop').hidden`), false);
      await val(page, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
      assert.equal(await val(page, `document.getElementById('agent-pop').hidden`), true);
    },
  },
];
