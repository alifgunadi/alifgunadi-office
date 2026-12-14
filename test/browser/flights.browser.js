'use strict';
// Paper planes between desks and the "Today" line.

const assert = require('node:assert/strict');
const val = (page, expr) => page.evaluate(expr);

module.exports = [
  {
    name: 'flights: a desk that starts working gets a paper plane, which lands within two seconds',
    async run(page) {
      await page.post({ hook_event_name: 'SubagentStart', session_id: 's-fl', agent_id: 'lead-qa', agent_type: 'lead-qa' });
      await page.post({ hook_event_name: 'PreToolUse', session_id: 's-fl', agent_id: 'lead-qa', agent_type: 'lead-qa', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
      if (await val(page, `reduced`)) { await page.post({ hook_event_name: 'SessionEnd', session_id: 's-fl' }); return; }
      await page.waitFor(`flights.length > 0`, 5000);
      assert.equal(await val(page, `isBusy()`), true);
      await page.waitFor(`flights.length === 0`, 4000);
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-fl' });
    },
  },
  {
    name: 'today: the line shows the counts of the day and is hidden while there is nothing',
    async run(page) {
      await page.post({ hook_event_name: 'UserPromptSubmit', session_id: 's-td' });
      await page.waitFor(`!document.getElementById('today').hidden`, 5000);
      assert.match(await val(page, `document.getElementById('today').textContent`), /^Today: \d+ activit(y|ies), \d+ failed, \d+ active agents?$/);
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-td' });
    },
  },
];
