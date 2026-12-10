'use strict';
// The agent cards (Status tab of the side panel): a click on a desk unfolds that agent's card with what it did lately; a second click on its header, or Escape, folds it.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
const clickDesk = (page, id) => val(page, `(() => { const p = layout.byId.get('${id}'), f = deskFront(p), s = pj(f[0], f[1] - 20 * p.k, 20), r = canvas.getBoundingClientRect(); const ev = new MouseEvent('click', { clientX: r.left + s[0] * sc, clientY: r.top + s[1] * sc, bubbles: true }); canvas.dispatchEvent(ev); return true; })()`);

module.exports = [
  {
    name: 'agent card: opens on a click on a desk with that agent\'s activities, and closes with the button',
    async run(page) {
      await page.post({ hook_event_name: 'SubagentStart', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'PreToolUse', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
      await page.waitFor(`deskMap.get('lead-qa') && deskMap.get('lead-qa').status === 'working' && layout.byId.get('lead-qa')`);
      assert.equal(await val(page, `!!document.querySelector('.agent-row.is-open')`), false);
      await clickDesk(page, 'lead-qa');
      await page.waitFor(`!!document.querySelector('.agent-row.is-open')`);
      assert.match(await val(page, `document.querySelector('.agent-row.is-open .agent-row-name').textContent`), /QA/);
      assert.equal(await val(page, `document.getElementById('panel-status').hidden`), false, 'the Status tab came forward');
      assert.ok(Number(await val(page, `document.querySelectorAll('.agent-row.is-open .agent-card-log li').length`)) >= 1);
      await val(page, `closeAgentCard(); true`);
      assert.equal(await val(page, `!!document.querySelector('.agent-row.is-open')`), false);
      await page.post({ hook_event_name: 'SubagentStop', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-card' }); // nobody keeps working for the tests that follow
    },
  },
  {
    name: 'social actions: the card has the buttons (not on his own card) and an action makes the agent answer',
    async run(page) {
      await val(page, `openAgentCard('lead-qa'); true`);
      assert.equal(await val(page, `!!document.querySelector('.agent-row.is-open #agent-card-actions')`), true);
      assert.equal(Number(await val(page, `document.querySelectorAll('#agent-card-actions button[data-action]').length`)), 7);
      await val(page, `playAction('lead-qa', 'wave'); true`);
      assert.equal(await val(page, `emotes.has('lead-qa') && emotes.has(MAIN_ID)`), true);
      assert.ok(String(await val(page, `emotes.get('lead-qa').text`)).length > 0);
      await val(page, `openAgentCard(MAIN_ID); true`);
      assert.equal(await val(page, `document.getElementById('agent-card-actions').parentNode.id`), 'agent-actions-holder');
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
      assert.equal(await val(page, `!!document.querySelector('.agent-row.is-open')`), true);
      await val(page, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
      assert.equal(await val(page, `!!document.querySelector('.agent-row.is-open')`), false);
    },
  },
];
