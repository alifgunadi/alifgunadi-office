'use strict';
// The social actions of AlifGunadi towards other characters: what they answer and when somebody glances up (public/js/interact-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'interact-logic.js'), 'utf8'), ctx, { filename: 'interact-logic.js' });
const run = (code) => vm.runInContext(code, ctx);
const roles = ['main', 'product-manager', 'lead-business-analyst', 'lead-solution-engineer', 'lead-ux', 'lead-system-analyst', 'lead-software-engineer', 'lead-ui', 'lead-qa', 'lead-security', 'lead-dba', 'lead-devops', 'some-guest'];
const statuses = ['working', 'waiting', 'done', 'idle', undefined, 'whatever'];
const actions = () => run('INTERACT_EMOTES.concat(INTERACT_TOPICS).map((a) => a.id)');
const reply = (a, r, s, n) => run(`interactReply(${JSON.stringify(a)}, ${JSON.stringify(r)}, ${JSON.stringify(s)}, ${n})`);

describe('interactReply', () => {
  it('answers every action for every role and state with a line that fits a bubble', () => {
    for (const a of actions()) for (const r of roles) for (const s of statuses) for (const n of [0, 1, 2, 3, 7]) {
      const t = reply(a, r, s, n);
      assert.ok(typeof t === 'string' && t.length > 0 && t.length <= 32, `${a} / ${r} / ${s} / ${n}: "${t}"`);
    }
  });
  it('says what the role is busy with when it is working and is asked', () => {
    assert.match(reply('ask-work', 'lead-qa', 'working', 0), /bug/i);
    assert.match(reply('ask-work', 'some-guest', 'working', 0), /task/i);
    assert.notEqual(reply('ask-work', 'lead-qa', 'idle', 0), reply('ask-work', 'lead-qa', 'working', 0));
  });
  it('rotates through the lines and never throws on odd input', () => {
    const seen = new Set([0, 1, 2, 3].map((n) => reply('wave', 'lead-ui', 'idle', n)));
    assert.ok(seen.size >= 2, 'more than one line in turn');
    assert.equal(reply('wave', 'lead-ui', 'idle', -5) !== '', true);
    assert.equal(reply('wave', 'lead-ui', 'idle', NaN) !== '', true);
  });
  it('gives nothing for an action that does not exist', () => {
    assert.equal(reply('dance', 'lead-qa', 'idle', 0), '');
    assert.equal(run("interactActionById('dance')"), null);
    assert.equal(run("interactActionById('wave').icon !== ''"), true);
  });
});

describe('cooldowns', () => {
  it('lets an action through once the cooldown has passed', () => {
    const cd = run('INTERACT_COOLDOWN_MS');
    assert.equal(run('interactReady(undefined, 100)'), true);
    assert.equal(run('interactReady(0, 100)'), true);
    assert.equal(run('interactReady(1000, 1000 + 10)'), false);
    assert.equal(run(`interactReady(1000, 1000 + ${cd})`), true);
  });
  it('makes somebody glance up only when he is close and not too often', () => {
    const r = run('REACT_RADIUS'), cd = run('REACT_COOLDOWN_MS');
    assert.equal(run(`reactionDue(${r - 1}, undefined, 5)`), true);
    assert.equal(run(`reactionDue(${r + 1}, undefined, 5)`), false);
    assert.equal(run(`reactionDue(${r - 1}, 1000, 1000 + ${cd - 1})`), false);
    assert.equal(run(`reactionDue(${r - 1}, 1000, 1000 + ${cd})`), true);
  });
  it('turns the eyes towards him', () => {
    assert.equal(run('reactionLook(30)'), 1);
    assert.equal(run('reactionLook(-30)'), -1);
    assert.equal(run('reactionLook(0.4)'), 0);
  });
});

describe('closeness (optional arguments)', () => {
  it('reactionDue scales the radius and the cooldown, and ignores bad factors', () => {
    const r = run('REACT_RADIUS'), cd = run('REACT_COOLDOWN_MS');
    assert.equal(run(`reactionDue(${r * 1.2}, undefined, 5, 1.5, 1)`), true);
    assert.equal(run(`reactionDue(${r * 1.2}, undefined, 5)`), false);
    assert.equal(run(`reactionDue(${r - 1}, 1000, 1000 + ${cd * 0.5}, 1, 0.45)`), true);
    assert.equal(run(`reactionDue(${r - 1}, 1000, 1000 + ${cd * 0.5})`), false);
    assert.equal(run(`reactionDue(${r + 1}, undefined, 5, 0, -3)`), false);
    assert.equal(run(`reactionDue(${r - 1}, 1000, 1000 + ${cd - 1}, NaN, NaN)`), false);
  });
  it('interactReply is unchanged without a tier and warmer lines (<= 32 characters) come only for emotes from tier 1', () => {
    for (const a of actions()) for (const n of [0, 1, 2, 3, 7]) assert.equal(run(`interactReply(${JSON.stringify(a)}, 'lead-qa', 'idle', ${n}, 0)`), reply(a, 'lead-qa', 'idle', n));
    const emotes = run('INTERACT_EMOTES.map((a) => a.id)');
    for (const tier of [1, 2, 3]) for (const a of actions()) for (const s of statuses) for (const n of [0, 1, 2, 3, 5, 7, 9]) {
      const t = run(`interactReply(${JSON.stringify(a)}, 'lead-qa', ${JSON.stringify(s)}, ${n}, ${tier})`);
      assert.ok(typeof t === 'string' && t.length > 0 && t.length <= 32, `${a} / ${s} / ${n} / ${tier}: "${t}"`);
      if (!emotes.includes(a) || n % 2 === 0) assert.equal(t, reply(a, 'lead-qa', s, n), 'topics and even turns keep the ordinary line');
    }
    assert.ok(run(`INTERACT_WARM[2]`).includes(run(`interactReply('wave', 'lead-qa', 'idle', 1, 2)`)));
  });
  it('a tier outside the table counts as a stranger', () => {
    for (const t of ['-1', '9', 'NaN', 'undefined', "'x'"]) assert.equal(run(`interactReply('wave', 'lead-qa', 'idle', 1, ${t})`), reply('wave', 'lead-qa', 'idle', 1));
  });
});

describe('bows', () => {
  it('stands upright, goes down in two steps, holds, comes up and is upright before and after', () => {
    const lv = (age) => run(`bowLevel(${age})`);
    assert.deepEqual([-5, 0, 100, 300, 429, 430, 1000, 1699, 1700, 1829, 1830, 2199, 2200, 99999].map(lv), [0, 0, 0, 1, 1, 2, 2, 2, 1, 1, 0, 0, 0, 0]);
    for (const bad of ['NaN', 'undefined', 'null', "'x'"]) assert.equal(run(`bowLevel(${bad})`), 0);
  });
  it('is active only inside its time, and never when it never started', () => {
    assert.equal(run('bowActive(undefined, 5000)'), false);
    assert.equal(run('bowActive(0, 5000)'), false);
    assert.equal(run('bowActive(1000, 2000)'), true);
    assert.equal(run('bowActive(1000, 1000 + BOW_MS)'), false);
  });
  it('starts once per approach: close and armed, then only after it has been far away', () => {
    assert.equal(run('bowDue(BOW_RADIUS, undefined)'), true);
    assert.equal(run('bowDue(BOW_RADIUS + 1, true)'), false);
    assert.equal(run('bowDue(10, false)'), false);
    assert.equal(run('bowRearm(BOW_REARM)'), false);
    assert.equal(run('bowRearm(BOW_REARM + 1)'), true);
    assert.ok(run('BOW_REARM > BOW_RADIUS'), 'hysteresis, or it would bow again at the edge');
  });
});

describe('waking up', () => {
  it('wakes up when he is close and keeps somebody awake until the time is over', () => {
    assert.equal(run('wakeDue(WAKE_RADIUS)'), true);
    assert.equal(run('wakeDue(WAKE_RADIUS + 1)'), false);
    assert.equal(run('awakeActive(undefined, 5)'), false);
    assert.equal(run('awakeActive(0, 5)'), false);
    assert.equal(run('awakeActive(1000 + WAKE_MS, 1000 + WAKE_MS - 1)'), true);
    assert.equal(run('awakeActive(1000 + WAKE_MS, 1000 + WAKE_MS)'), false);
    assert.equal(run('WAKE_MS'), 120000);
  });
});

describe('acting out an emote', () => {
  const pose = (a, who, age) => JSON.parse(run(`JSON.stringify(actPose(${JSON.stringify(a)}, ${JSON.stringify(who)}, ${age}))`));
  const emotes = () => run('INTERACT_EMOTES.map((a) => a.id)');
  it('every emote has a gesture for both sides, the questions and unknown actions none', () => {
    const T = run('ACT_MS');
    for (const a of emotes()) for (const who of ['giver', 'taker']) for (const age of [0, 100, T / 2, T - 1]) {
      const p = pose(a, who, age);
      assert.ok(p && typeof p.kind === 'string', `${a} / ${who} / ${age}`);
      assert.ok(p.u >= 0 && p.u <= 1 && p.w >= -1 && p.w <= 1, `${a} / ${who} / ${age}: ${JSON.stringify(p)}`);
    }
    for (const a of ['ask-work', 'ask-tired', 'ask-lunch', 'dance', 'toString', '__proto__']) assert.equal(pose(a, 'giver', 500), null, a);
  });
  it('starts and ends at rest, and only inside its time', () => {
    const T = run('ACT_MS');
    for (const a of emotes()) {
      assert.equal(pose(a, 'giver', 0).u, 0, a);
      assert.ok(pose(a, 'taker', T - 1).u < 0.01, a);
      for (const age of [-1, T, T + 500, 'NaN', 'undefined']) assert.equal(pose(a, 'giver', age), null, `${a} / ${age}`);
    }
  });
  it('a gift goes from his hand to the other one at the handoff, and is sipped or smelled afterwards', () => {
    const H = run('ACT_HANDOFF_MS');
    for (const [a, prop, after] of [['coffee', 'mug', 'sip'], ['flower', 'flower', 'smell']]) {
      assert.deepEqual([pose(a, 'giver', H - 200).prop, pose(a, 'taker', H - 200).prop], [prop, null], a + ' before');
      assert.deepEqual([pose(a, 'giver', H + 10).prop, pose(a, 'taker', H + 10).prop], [null, prop], a + ' after');
      assert.equal(pose(a, 'taker', H + 10).kind, after);
      assert.ok(pose(a, 'taker', H - 1).u > 0.9, a + ': the other one reaches out as it comes');
      assert.equal(pose(a, 'taker', 100).u, 0, a + ': and waits before');
      assert.ok(Math.max(...[1400, 1500, 1600, 1700].map((t) => pose(a, 'taker', t).w)) > 0.9, a + ': up to the face once');
    }
  });
  it('coffee together: both hold a mug the whole time and sip', () => {
    for (const who of ['giver', 'taker']) {
      assert.equal(pose('coffeetogether', who, 50).prop, 'mug');
      assert.ok(pose('coffeetogether', who, 600).w > 0.9);
    }
  });
  it('is active only inside its time, and a gift is thanked for once it is in the hand', () => {
    assert.equal(run('actActive(undefined, 5)'), false);
    assert.equal(run('actActive({ t0: 1000 }, 999)'), false);
    assert.equal(run('actActive({ t0: 1000 }, 1000)'), true);
    assert.equal(run('actActive({ t0: 1000 }, 1000 + ACT_MS)'), false);
    assert.equal(run('actAnswerDelay("coffee", 400)'), run('ACT_HANDOFF_MS'));
    assert.equal(run('actAnswerDelay("flower", 400)'), run('ACT_HANDOFF_MS'));
    for (const a of ['wave', 'hug', 'coffeetogether', 'ask-work', 'nope']) assert.equal(run(`actAnswerDelay(${JSON.stringify(a)}, 400)`), 400, a);
  });
});
