'use strict';
// The moods of the people and of the dragon (public/js/emotion-logic.js), run in a vm without a browser.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Object, Array });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'emotion-logic.js'), 'utf8'), ctx, { filename: 'emotion-logic.js' });
const run = (code) => vm.runInContext(code, ctx);
const emo = (c) => { ctx.c = c; return run('emotionOf({}, c)'); };
const E = () => run('Emotion');

describe('Emotion', () => {
  it('has eight distinct values and is frozen', () => {
    const e = E();
    assert.equal(Object.keys(e).length, 8);
    assert.equal(new Set(Object.values(e)).size, 8);
    assert.ok(run('Object.isFrozen(Emotion)'));
  });
  it('gives every value its own index and 0 to anything unknown', () => {
    const idx = Object.values(E()).map((v) => { ctx.v = v; return run('emotionIndex(v)'); });
    assert.equal(new Set(idx).size, 8);
    assert.deepEqual([...idx].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7]);
    for (const bad of ['', 'nope', null, undefined, 7, {}]) { ctx.v = bad; assert.equal(run('emotionIndex(v)'), 0); }
  });
});

describe('emotionOf', () => {
  it('lets the desk status win over a glance, a laugh and a slot animation', () => {
    const busy = { inLounge: true, chatLaugh: true, reacting: true, slotAnim: 'game', atDesk: true };
    assert.equal(emo({ ...busy, status: 'waiting' }), E().WAITING);
    assert.equal(emo({ ...busy, status: 'working' }), E().FOCUSED);
  });
  it('sleeps only at the desk and only when idle', () => {
    assert.equal(emo({ status: 'idle', atDesk: true }), E().SLEEPY);
    assert.notEqual(emo({ status: 'idle', atDesk: false }), E().SLEEPY);
    assert.notEqual(emo({ status: 'done', atDesk: true }), E().SLEEPY);
    assert.notEqual(emo({ status: 'working', atDesk: true }), E().SLEEPY);
  });
  it('is happy when it laughs in the lounge, excited at the TV or the arcade, surprised when it glances up', () => {
    assert.equal(emo({ status: 'idle', inLounge: true, chatLaugh: true }), E().HAPPY);
    assert.equal(emo({ status: 'idle', inLounge: true, slotAnim: 'game' }), E().EXCITED);
    assert.equal(emo({ status: 'idle', inLounge: true, slotAnim: 'watch' }), E().EXCITED);
    assert.equal(emo({ status: 'idle', reacting: true }), E().SURPRISED);
    assert.equal(emo({ status: 'idle', chatLaugh: true }), E().NEUTRAL, 'a laugh outside the lounge changes nothing');
  });
  it('shows no chat laughter with reduced motion', () => {
    assert.equal(emo({ status: 'idle', inLounge: true, chatLaugh: true, reduced: true }), E().NEUTRAL);
  });
  it('is sad after a failure only when idle or done, and never over waiting or working', () => {
    assert.equal(emo({ status: 'idle', recentFail: true }), E().SAD);
    assert.equal(emo({ status: 'done', recentFail: true }), E().SAD);
    assert.equal(emo({ status: 'working', recentFail: true }), E().FOCUSED);
  });
  it('falls back to neutral on garbage without throwing', () => {
    for (const bad of ['undefined', 'null', '42', "'x'", '[]', '{}', '{ status: {} }', '{ get status() { throw new Error("x"); } }']) {
      assert.equal(run(`emotionOf(undefined, ${bad})`), E().NEUTRAL, bad);
    }
    assert.equal(run('emotionOf()'), E().NEUTRAL);
  });
});

describe('petEmotion', () => {
  it('sleeps when it rests, is happy when it hops, else plain, and rest beats joy', () => {
    assert.equal(run('petEmotion({ rest: true })'), E().SLEEPY);
    assert.equal(run('petEmotion({ joyOn: true })'), E().HAPPY);
    assert.equal(run('petEmotion({ rest: true, joyOn: true })'), E().SLEEPY);
    assert.equal(run('petEmotion({})'), E().NEUTRAL);
    assert.equal(run('petEmotion()'), E().NEUTRAL);
    assert.equal(run('petEmotion(null)'), E().NEUTRAL);
  });
});
