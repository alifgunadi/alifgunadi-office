'use strict';
// The relationship points, tiers and levels (public/js/relation-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, JSON, Object, Array, Date, isFinite, isNaN });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'relation-logic.js'), 'utf8'), ctx, { filename: 'relation-logic.js' });
const run = (code) => vm.runInContext(code, ctx);
const J = (v) => JSON.stringify(v);
const T0 = new Date(2026, 5, 10, 12, 0, 0).getTime(), DAY = 24 * 3600 * 1000;
const award = (id, kind, action, now) => run(`relationAward(S, ${J(id)}, ${J(kind)}, ${J(action)}, ${now})`);
const fresh = () => run('S = relationNew()');

describe('tiers and levels', () => {
  it('switches tier at 20, 80 and 200 points', () => {
    const at = (p) => run(`RELATION_TIERS[relationTier(${p})].label`);
    assert.deepEqual([0, 19, 20, 79, 80, 199, 200, 5000].map(at), ['Stranger', 'Stranger', 'Acquaintance', 'Acquaintance', 'Close', 'Close', 'Best friend', 'Best friend']);
    assert.equal(run('relationTier(-5)'), 0);
    assert.equal(run('relationTier(NaN)'), 0);
  });
  it('has a level curve that rises, starts at 1 and stops at 20', () => {
    assert.deepEqual([0, 9, 10, 39, 40, 90].map((p) => run(`relationLevel(${p})`)), [1, 1, 2, 2, 3, 4]);
    assert.equal(run('relationLevel(5000)'), 20);
    assert.equal(run('relationLevel(1e9)'), 20);
    let prev = 0;
    for (let p = 0; p <= 5000; p += 7) { const l = run(`relationLevel(${p})`); assert.ok(l >= prev); prev = l; }
  });
  it('keeps the progress inside 0..1', () => {
    for (const p of [-3, 0, 5, 10, 39, 40, 3609, 3610, 5000, NaN]) {
      const x = run(`relationProgress(${p})`);
      assert.ok(x >= 0 && x <= 1, `${p}: ${x}`);
    }
    assert.equal(run('relationProgress(5000)'), 1);
  });
  it('greets from further away and more often as the tier rises', () => {
    let r = 0, c = 2;
    for (let t = 0; t < 4; t++) {
      const g = run(`relationGreetScale(${t})`);
      assert.ok(g.radius >= r && g.cooldown <= c); r = g.radius; c = g.cooldown;
    }
    assert.deepEqual(J(run('relationGreetScale(0)')), J({ radius: 1, cooldown: 1 }));
    assert.deepEqual(J(run('relationGreetScale(99)')), J(run('relationGreetScale(0)')));
  });
});

describe('relationAward', () => {
  it('gives the base points per kind, the warm emotes more, "send back" nothing', () => {
    fresh();
    assert.equal(award('lead-qa', 'emote', 'wave', T0).gained, 3);
    assert.equal(award('lead-dba', 'emote', 'hug', T0).gained, 4);
    assert.equal(award('lead-ui', 'topic', 'ask-work', T0).gained, 2);
    assert.equal(award('lead-ux', 'order', 'lounge', T0).gained, 1);
    assert.equal(award('lead-ux', 'order', 'back', T0).gained, 0);
    assert.equal(award('pet', 'pet', 'feed', T0).gained, 2);
  });
  it('gives nothing for an unknown kind, a bad id or a bad time', () => {
    fresh();
    for (const [id, k, t] of [['x', 'dance', T0], ['', 'emote', T0], ['../x', 'emote', T0], ['__proto__', 'emote', T0], ['a'.repeat(65), 'emote', T0], ['x', 'emote', 'NaN'], ['x', 'emote', 'Infinity']]) {
      assert.equal(award(id, k, 'wave', t).gained, 0, `${id} ${k} ${t}`);
    }
    assert.equal(run('relationAward(null, "x", "emote", "wave", 1)').gained, 0);
    assert.equal(run('Object.keys(S.e).length'), 0);
    assert.equal(run('({}).polluted'), undefined);
  });
  it('gives less for each rewarded action of the day, at least 1, and 1 for the same action again', () => {
    fresh();
    const got = ['wave', 'highfive', 'coffee', 'cheer'].map((a, i) => award('lead-qa', 'emote', a, T0 + i).gained);
    assert.deepEqual(got, [3, 2, 1, 1]);
    assert.equal(award('lead-qa', 'emote', 'cheer', T0 + 5).gained, 1);
  });
  it('stops at the daily cap per character and starts again the next day (also when the clock goes back)', () => {
    fresh();
    const acts = ['wave', 'highfive', 'coffee', 'cheer', 'hug', 'flower'];
    let total = 0;
    for (let i = 0; i < 60; i++) total += award('lead-qa', 'emote', acts[i % acts.length], T0 + i).gained;
    assert.equal(total, run('RELATION_DAILY_CAP'));
    assert.equal(award('lead-qa', 'emote', 'wave', T0 + 100).gained, 0);
    assert.equal(award('lead-dba', 'emote', 'wave', T0 + 100).gained, 3, 'another character has its own cap');
    assert.equal(award('lead-qa', 'emote', 'wave', T0 + DAY).gained, 3);
    assert.equal(award('lead-qa', 'emote', 'highfive', T0 - 3 * DAY).gained > 0, true);
  });
  it('reports a tier-up once and never goes over the point limit', () => {
    fresh();
    let ups = 0, day = 0;
    for (let i = 0; i < 4000; i++) { if (i % 6 === 0) day++; if (award('lead-qa', 'emote', i % 2 ? 'wave' : 'hug', T0 + day * DAY + i).tierUp) ups++; }
    assert.equal(ups, 3);
    assert.equal(run('S.e["lead-qa"].p'), 5000);
  });
  it('keeps 64 entries, drops the one touched longest ago and never the one just awarded', () => {
    fresh();
    for (let i = 0; i < 70; i++) award('c' + i, 'emote', 'wave', T0 + i * 10);
    const ids = run('Object.keys(S.e)');
    assert.equal(ids.length, 64);
    assert.ok(!ids.includes('c0') && !ids.includes('c5') && ids.includes('c6') && ids.includes('c69'));
  });
});

describe('relationTop', () => {
  it('lists the best first, skips excluded ids and zero points, and cuts to n', () => {
    fresh();
    award('a', 'emote', 'hug', T0); award('b', 'emote', 'wave', T0); award('b', 'topic', 'ask-work', T0 + 1); award('pet', 'pet', 'feed', T0); award('b', 'emote', 'cheer', T0 + 2); award('c', 'emote', 'hug', T0);
    run('S.e.zero = { p: 0, d: "", t: 0, n: 0, u: 0, a: "" }');
    const top = run('relationTop(S, 3, ["pet"])');
    assert.equal(J(top.map((t) => t.id)), J(['b', 'a', 'c']));
    assert.equal(top[0].points, 5);
    assert.deepEqual([top[0].tier, top[0].level], [0, 1]);
    assert.equal(run('relationTop(S, 0).length'), 0);
    assert.equal(J(run('relationTop(null, 3)')), '[]');
  });
});

describe('serialise and parse', () => {
  it('round-trips the state', () => {
    fresh();
    award('lead-qa', 'emote', 'hug', T0); award('guest:abc', 'topic', 'ask-lunch', T0 + 5);
    const text = run('relationSerialize(S)');
    assert.equal(JSON.parse(text).v, 1);
    assert.equal(run(`relationSerialize(relationParse(${J(text)}))`), text);
  });
  it('returns an empty state for anything that is not a good blob and never throws', () => {
    const bad = [null, undefined, '', '{', '[]', 'null', '"x"', '12', '{"v":2,"e":{}}', '{"v":1}', '{"v":1,"e":[]}', '{"v":1,"e":"x"}', J({ v: 1, e: 5 }), 'x'.repeat(200000)];
    for (const b of bad) assert.equal(run(`Object.keys(relationParse(${b === undefined ? 'undefined' : J(b)}).e).length`), 0, String(b).slice(0, 30));
    assert.equal(run('Object.keys(relationParse(12345).e).length'), 0);
    assert.equal(run('Object.keys(relationParse({}).e).length'), 0);
  });
  it('drops bad entries (a bad id, a non-number), clamps numbers and keeps good ones', () => {
    const blob = '{"v":1,"e":{"__proto__":{"p":5},"ok":{"p":50,"d":"2026-06-10","t":5,"n":2,"u":7,"a":"wave"},"neg":{"p":-4},"str":{"p":"9"},"nan":{"p":null},"big":{"p":9e99,"t":99,"n":-4,"u":-1,"d":"x","a":"<b>"},"bad id!":{"p":3},"arr":[1],"nul":null,"constructor":{"p":1}}}';
    const s = run(`relationParse(${J(blob)})`);
    assert.deepEqual(Object.keys(s.e).sort(), ['big', 'constructor', 'neg', 'ok']);
    assert.equal(s.e.neg.p, 0, 'a negative number is clamped');
    assert.equal(s.e.ok.p, 50);
    assert.deepEqual([s.e.big.p, s.e.big.t, s.e.big.n, s.e.big.u, s.e.big.d, s.e.big.a], [5000, 20, 0, 0, '', '']);
    assert.equal(run('({}).p'), undefined);
  });
  it('keeps the newest 64 of a big blob', () => {
    const e = {};
    for (let i = 0; i < 300; i++) e['c' + i] = { p: 1, d: '2026-06-10', t: 1, n: 1, u: i + 1, a: '' };
    const ids = Object.keys(run(`relationParse(${J(J({ v: 1, e }))}).e`));
    assert.equal(ids.length, 64);
    assert.ok(ids.includes('c299') && !ids.includes('c235') && ids.includes('c236'));
  });
});
