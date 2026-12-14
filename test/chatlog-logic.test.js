'use strict';
// The conversation log of the "Obrolan" tab (public/js/chatlog-logic.js), run in a vm without a browser.
const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number, Date, String, Array, Object });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'chatlog-logic.js'), 'utf8'), ctx, { filename: 'chatlog-logic.js' });
const run = (code) => vm.runInContext(code, ctx);
const newLog = (max) => run(`makeChatLog(${max === undefined ? '' : max})`);
const line = (over) => ({ t: 1000, from: 'main', to: 'lead-ui', kind: 'action', text: 'Sapa', ...over });
// objects made inside the vm have another Object.prototype: compare through JSON
const plain = (v) => JSON.parse(JSON.stringify(v));

describe('makeChatLog', () => {
  it('keeps entries in the order they were added and returns what it stored', () => {
    const log = newLog();
    const a = log.add(line({ t: 1, text: 'satu' })), b = log.add(line({ t: 5000, from: 'lead-ui', to: 'main', kind: 'reply', text: 'dua' }));
    assert.equal(a.text, 'satu');
    assert.equal(b.kind, 'reply');
    assert.deepEqual(plain(log.list()).map((e) => e.text), ['satu', 'dua']);
  });

  it('drops the oldest entries beyond the cap (200 by default)', () => {
    const log = newLog(3);
    for (let i = 0; i < 5; i++) log.add(line({ t: i * 5000, text: 'n' + i }));
    assert.deepEqual(plain(log.list()).map((e) => e.text), ['n2', 'n3', 'n4']);
    const big = newLog();
    for (let i = 0; i < 250; i++) big.add(line({ t: i * 5000, text: 'n' + i }));
    const all = plain(big.list());
    assert.equal(all.length, 200);
    assert.equal(all[0].text, 'n50');
    assert.equal(all[199].text, 'n249');
    assert.equal(run('CHATLOG_MAX'), 200);
  });

  it('collapses whitespace, trims, and cuts a long text to 240 characters', () => {
    const log = newLog();
    assert.equal(log.add(line({ text: '  hello \n\t  world  ' })).text, 'hello world');
    const long = log.add(line({ t: 9000, text: 'x'.repeat(500) }));
    assert.equal(Array.from(long.text).length, 240);
    assert.ok(long.text.endsWith('…'));
    const emoji = log.add(line({ t: 20000, text: '\u{1F600}'.repeat(300) }));
    assert.equal(Array.from(emoji.text).length, 240); // never splits a surrogate pair
    assert.ok(!/[\ud800-\udbff]$/.test(emoji.text.slice(0, -1)));
  });

  it('ignores entries without text, without a speaker, and things that are not entries', () => {
    const log = newLog();
    for (const bad of [null, undefined, 42, 'x', [], {}, line({ text: '' }), line({ text: '   \n ' }), line({ text: undefined }), line({ text: {} }), line({ text: null }),
      line({ from: '' }), line({ to: '' }), line({ from: undefined }), line({ to: 7 })]) {
      assert.equal(log.add(bad), null);
    }
    assert.equal(log.list().length, 0);
  });

  it('accepts a number as text, falls back to the action kind and to the current time', () => {
    const log = newLog();
    assert.equal(log.add(line({ text: 5 })).text, '5');
    const odd = log.add(line({ t: 9000, kind: 'shout', text: 'a' }));
    assert.equal(odd.kind, 'action');
    const before = Date.now();
    const e = log.add(line({ t: NaN, text: 'b' }));
    assert.ok(e.t >= before && e.t <= Date.now());
  });

  it('merges an identical line that follows within a second, but not a later one or a different one', () => {
    const log = newLog();
    assert.ok(log.add(line({ t: 10000 })));
    assert.equal(log.add(line({ t: 10500 })), null);          // same line, 0.5 s later
    assert.ok(log.add(line({ t: 12000 })));                   // same line, 1.5 s after the last stored one
    assert.ok(log.add(line({ t: 12100, text: 'Lain' })));     // other text
    assert.ok(log.add(line({ t: 12200, text: 'Lain', to: 'lead-qa' }))); // other listener
    assert.ok(log.add(line({ t: 12300, text: 'Lain', to: 'lead-qa', kind: 'reply' }))); // other kind
    assert.equal(log.list().length, 5);
  });

  it('only merges with the entry right before it', () => {
    const log = newLog();
    log.add(line({ t: 100 }));
    log.add(line({ t: 200, from: 'lead-ui', to: 'main', kind: 'reply', text: 'Halo' }));
    assert.ok(log.add(line({ t: 300 })));
    assert.equal(log.list().length, 3);
  });

  it('clear() empties the log and it can be used again', () => {
    const log = newLog();
    log.add(line({ t: 1 }));
    log.clear();
    assert.deepEqual(plain(log.list()), []);
    assert.ok(log.add(line({ t: 2 })));
    assert.equal(log.list().length, 1);
  });

  it('list() is a copy: changing it does not change the log', () => {
    const log = newLog();
    log.add(line());
    log.list().length = 0;
    assert.equal(log.list().length, 1);
  });

  it('a bad cap falls back to 200', () => {
    for (const max of ['NaN', '0', '-3', "'x'"]) {
      const log = newLog(max);
      for (let i = 0; i < 210; i++) log.add(line({ t: i * 5000, text: 't' + i }));
      assert.equal(log.list().length, 200, max);
    }
  });
});

describe('chatPairKey and chatGroupTurns', () => {
  it('names the pair the same way whichever side speaks', () => {
    assert.equal(run("chatPairKey('main', 'lead-ui')"), run("chatPairKey('lead-ui', 'main')"));
    assert.notEqual(run("chatPairKey('main', 'lead-ui')"), run("chatPairKey('main', 'lead-qa')"));
  });

  it('groups consecutive entries of the same pair into one turn', () => {
    ctx.sample = [
      line({ t: 1, from: 'main', to: 'lead-ui', kind: 'question', text: 'What are you up to?' }),
      line({ t: 2, from: 'lead-ui', to: 'main', kind: 'reply', text: 'Ngoding' }),
      line({ t: 3, from: 'main', to: 'lead-ui', kind: 'action', text: 'Give coffee' }),
      line({ t: 4, from: 'main', to: 'reception', kind: 'question', text: 'What time is it?' }),
      line({ t: 5, from: 'reception', to: 'main', kind: 'reply', text: "It's 14:07" }),
      line({ t: 6, from: 'main', to: 'lead-ui', kind: 'action', text: 'Sapa' }),
    ];
    const turns = plain(run('chatGroupTurns(sample)'));
    assert.deepEqual(turns.map((g) => g.entries.length), [3, 2, 1]);
    assert.deepEqual(turns.map((g) => [g.t0, g.t1]), [[1, 3], [4, 5], [6, 6]]);
    assert.deepEqual(turns.map((g) => [g.a, g.b]), [['main', 'lead-ui'], ['main', 'reception'], ['main', 'lead-ui']]);
  });

  it('gives no turns for nothing, and skips holes', () => {
    assert.deepEqual(plain(run('chatGroupTurns([])')), []);
    assert.deepEqual(plain(run('chatGroupTurns()')), []);
    ctx.holes = [null, line({ t: 1 }), undefined];
    assert.equal(run('chatGroupTurns(holes)').length, 1);
  });
});

describe('chatClock', () => {
  it('formats local time as HH:MM with leading zeros', () => {
    assert.equal(run('chatClock(new Date(2026, 0, 5, 9, 4).getTime())'), '09:04');
    assert.equal(run('chatClock(new Date(2026, 0, 5, 0, 0).getTime())'), '00:00');
    assert.equal(run('chatClock(new Date(2026, 5, 30, 23, 59, 59).getTime())'), '23:59');
  });

  it('shows --:-- for something that is not a time', () => {
    for (const v of ['NaN', 'undefined', "'abc'", 'Infinity']) assert.equal(run(`chatClock(${v})`), '--:--', v);
  });
});

describe('chatSpeakerLabel', () => {
  ctx.resolve = (id) => ({ main: 'Alif Gunadi', 'lead-ui': 'Lead UI' })[id] || '';

  it('asks the resolver for desks, including AlifGunadi', () => {
    assert.equal(run("chatSpeakerLabel('lead-ui', resolve)"), 'Lead UI');
    assert.equal(run("chatSpeakerLabel('main', resolve)"), 'Alif Gunadi');
  });

  it('has fixed labels for the receptionist and the dragon, whatever the resolver says', () => {
    assert.equal(run("chatSpeakerLabel('reception', resolve)"), 'Receptionist');
    assert.equal(run("chatSpeakerLabel('pet', resolve)"), 'Dragon');
    assert.equal(run("chatSpeakerLabel('pet', () => 'Other')"), 'Dragon');
    assert.equal(run("chatSpeakerLabel('reception')"), 'Receptionist');
  });

  it('falls back to the id when there is no resolver or it knows nothing', () => {
    assert.equal(run("chatSpeakerLabel('guest:x', resolve)"), 'guest:x');
    assert.equal(run("chatSpeakerLabel('lead-ui')"), 'lead-ui');
    assert.equal(run("chatSpeakerLabel('lead-ui', 5)"), 'lead-ui');
  });
});
