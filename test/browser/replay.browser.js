'use strict';
// The replay of the recent activity: the gear menu item plays the log again on the floor, live messages wait, Escape stops it.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);

module.exports = [
  {
    name: 'replay: it plays the recent activity again on the desks, ignores live messages meanwhile, and stops with the button',
    async run(page) {
      for (const id of ['lead-qa', 'lead-ux']) {
        await page.post({ hook_event_name: 'SubagentStart', session_id: 's-replay', agent_id: id, agent_type: id });
        await page.post({ hook_event_name: 'PreToolUse', session_id: 's-replay', agent_id: id, agent_type: id, tool_name: 'Read', tool_input: { file_path: 'a.js' } });
        await page.post({ hook_event_name: 'SubagentStop', session_id: 's-replay', agent_id: id, agent_type: id });
      }
      await page.waitFor(`serverState && serverState.log.length >= 6`);
      assert.equal(await val(page, `document.getElementById('replay-bar').hidden`), true);
      await val(page, `document.getElementById('btn-replay').click(); true`);
      assert.equal(await val(page, `document.getElementById('replay-bar').hidden`), false);
      assert.equal(await val(page, `document.getElementById('btn-replay').getAttribute('aria-checked')`), 'true');
      await page.waitFor(`replayIdx >= 1`, 10000); // it moves on
      // a live message does not change the replayed floor
      await page.post({ hook_event_name: 'UserPromptSubmit', session_id: 's-replay-live' });
      await page.sleep(300);
      assert.notEqual(await val(page, `deskMap.get('main').activity`), 'thinking...');
      await val(page, `document.getElementById('replay-stop').click(); true`);
      assert.equal(await val(page, `document.getElementById('replay-bar').hidden`), true);
      await page.waitFor(`deskMap.get('main').activity === 'thinking...'`, 10000); // the live state is back
      await page.post({ hook_event_name: 'Stop', session_id: 's-replay-live' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-replay-live' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-replay' });
    },
  },
  {
    name: 'replay: Escape stops it',
    async run(page) {
      await val(page, `startReplay(); true`);
      if (await val(page, `replayActive`)) {
        await val(page, `document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
        assert.equal(await val(page, `replayActive`), false);
      }
    },
  },
];
