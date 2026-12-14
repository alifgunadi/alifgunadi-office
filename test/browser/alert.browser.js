'use strict';
// The "needs you" alert: the tab title follows AlifGunadi's waiting status, and the gear menu item switches it off.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);

module.exports = [
  {
    name: 'alert: the tab title asks for approval while the main desk waits and goes back afterwards',
    async run(page) {
      await val(page, `alertOn = true; alertSt.lastNoise = -Infinity; true`);
      await page.post({ hook_event_name: 'SessionStart', session_id: 's-alert' });
      await page.post({ hook_event_name: 'Notification', session_id: 's-alert', notification_type: 'permission_prompt' });
      await page.waitFor(`document.title === '(!) Butuh approval'`);
      await page.post({ hook_event_name: 'PreToolUse', session_id: 's-alert', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
      await page.waitFor(`document.title === ALERT_BASE_TITLE`);
    },
  },
  {
    name: 'alert: switched off in the gear menu, the title stays as it is',
    async run(page) {
      await val(page, `alertOn = true; alertRefreshItem(); true`);
      await val(page, `document.getElementById('btn-alert-off').click(); true`);
      assert.equal(await val(page, `alertOn`), false);
      assert.equal(await val(page, `document.getElementById('btn-alert-on').getAttribute('aria-checked')`), 'false');
      assert.equal(await val(page, `document.getElementById('btn-alert-off').getAttribute('aria-checked')`), 'true');
      await page.post({ hook_event_name: 'Notification', session_id: 's-alert', notification_type: 'permission_prompt' });
      await page.sleep(500);
      assert.equal(await val(page, `document.title`), await val(page, `ALERT_BASE_TITLE`));
      await val(page, `document.getElementById('btn-alert-on').click(); true`); // back on
      await page.post({ hook_event_name: 'PreToolUse', session_id: 's-alert', tool_name: 'Read', tool_input: { file_path: 'a.js' } });
      await page.post({ hook_event_name: 'Stop', session_id: 's-alert' });
      await page.post({ hook_event_name: 'SessionEnd', session_id: 's-alert' });
    },
  },
];
