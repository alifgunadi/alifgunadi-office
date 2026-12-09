'use strict';
// The agent card: a click on a desk shows what that agent did lately, Escape and the close button hide it.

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
      assert.equal(await val(page, `document.getElementById('agent-card').hidden`), true);
      await clickDesk(page, 'lead-qa');
      await page.waitFor(`!document.getElementById('agent-card').hidden`);
      assert.match(await val(page, `document.getElementById('agent-card-title').textContent`), /QA/);
      assert.ok(Number(await val(page, `document.querySelectorAll('#agent-card-log li').length`)) >= 1);
      await val(page, `document.getElementById('agent-card-close').click(); true`);
      assert.equal(await val(page, `document.getElementById('agent-card').hidden`), true);
      await page.post({ hook_event_name: 'SubagentStop', session_id: 's-card', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-card' }); // nobody keeps working for the tests that follow
    },
  },
  {
    name: 'agent card: Escape closes it',
    async run(page) {
      await val(page, `openAgentCard('lead-qa'); true`);
      assert.equal(await val(page, `document.getElementById('agent-card').hidden`), false);
      await val(page, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
      assert.equal(await val(page, `document.getElementById('agent-card').hidden`), true);
    },
  },
];
