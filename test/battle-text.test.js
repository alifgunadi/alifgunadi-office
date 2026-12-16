'use strict';
// Duel texts: no forbidden term anywhere, every engine event has its line, blocked reasons and result headings.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const { loadBattle } = require('./battle-vm');

const { run, raw } = loadBattle(['battle-data.js', 'battle-type.js', 'battle-damage.js', 'battle-exp.js', 'battle-engine.js', 'battle-ai.js', 'battle-store-logic.js', 'battle-text-logic.js']);

function allStrings() {
  return run(`(() => {
    const out = [];
    for (const m of BATTLE_MENU) out.push(m.label);
    const names = ['Obsidrake', 'Vanekite'];
    out.push(battleIntroText('Product Manager'));
    for (const r of ['win', 'loss', 'draw', 'fled', 'interrupted']) out.push(battleResultHeading(r, 'Product Manager'));
    for (let s = 0; s < 30; s++) {
      const d = battleDuelNew({ playerPet: battlePetById('obsidrake'), playerLevel: 4, oppPet: battlePetById(BATTLE_PETS[1 + (s % 11)].id), oppLevel: 4, seed: s });
      while (!d.over) {
        const opts = battleActionList(d, 0).filter((a) => !a.blocked);
        const mine = opts[s % opts.length].action;
        for (const st of battleStepsFor(battleResolveTurn(d, [mine, battleAiChoose(d, 1)]), [d.sides[0].pet.name, d.sides[1].pet.name])) out.push(st.text);
      }
    }
    for (const p of BATTLE_PETS) for (const l of battleInfoLines(p, 4, 100)) out.push(l);
    for (const k of Object.keys(BATTLE_SKILLS)) out.push(battleSkillRowText(BATTLE_SKILLS[k]));
    out.push(battleBlockedReason({ status: 'working' }), battleBlockedReason({ status: 'waiting' }), battleBlockedReason({ active: true }), battleBlockedReason({ cooldownLeft: 5 }), battleBlockedReason({ replay: true }), battleBlockedReason({ dragonResting: true }));
    return out;
  })()`);
}

describe('duel texts', () => {
  it('never uses a forbidden term', () => {
    const terms = run('BATTLE_FORBIDDEN_TERMS');
    const strings = allStrings();
    assert.ok(strings.length > 200);
    // all-caps terms (PP, STAB) match as whole words, case-sensitive; the others anywhere, case-insensitive
    const hits = (s, t) => (t === t.toUpperCase() ? new RegExp('\\b' + t + '\\b').test(s) : s.toLowerCase().includes(t.toLowerCase()));
    for (const s of strings) for (const t of terms) assert.ok(!hits(s, t), `"${s}" has "${t}"`);
  });
  it('words the main events', () => {
    const steps = (ev) => run(`battleStepsFor(${JSON.stringify(ev)}, ["Obsidrake", "Vanekite"])`);
    assert.equal(steps([{ t: 'use', side: 1, skillId: 'breeze-cut', hp: [1, 1], energy: [3, 3] }])[0].text, 'Vanekite used Breeze Cut!');
    const hit = steps([{ t: 'hit', side: 1, target: 0, damage: 22, crit: true, score: 1, hit: 0, hits: 1, hp: [100, 100], energy: [3, 3] }])[0];
    assert.equal(hit.text, 'Strong hit! A critical hit!'); assert.deepEqual(hit.anim, { k: 'hit', side: 0, dmg: 22 });
    assert.equal(steps([{ t: 'hit', side: 0, target: 1, damage: 5, crit: false, score: 0, hit: 0, hits: 1, hp: [1, 1], energy: [1, 1] }])[0].text, '');
    assert.equal(steps([{ t: 'miss', side: 0, hp: [1, 1], energy: [1, 1] }])[0].text, 'It missed!');
    assert.equal(steps([{ t: 'end', result: 'win', reason: 'decision', hp: [1, 1], energy: [1, 1] }])[0].text, 'Time is up! Obsidrake leads.');
    assert.equal(steps([{ t: 'end', result: 'draw', reason: 'decision', hp: [1, 1], energy: [1, 1] }])[0].text, 'Time is up! It is a draw.');
    assert.equal(steps([{ t: 'turn', turn: 1, hp: [1, 1], energy: [1, 1] }]).length, 0);
  });
  it('gives each blocked reason in the right order', () => {
    const r = (o) => run(`battleBlockedReason(${JSON.stringify(o)})`);
    assert.equal(r({}), '');
    assert.equal(r({ status: 'working', active: true }), 'Busy working');
    assert.equal(r({ active: true, replay: true }), 'Duel in progress');
    assert.equal(r({ cooldownLeft: 10, replay: true }), 'Resting after a duel');
    assert.equal(r({ replay: true, dragonResting: true }), 'Replay is playing');
    assert.equal(r({ dragonResting: true }), 'Your dragon is resting');
    assert.equal(r({ isGuest: true }), 'No pet here');
  });
  it('words the result screen', () => {
    assert.equal(run('battleResultHeading("interrupted", "Lead UI")'), 'Lead UI got called back to work!');
    raw('S = battleStoreNew();');
    const res = run('battleStoreFinish(S, { agentId: "lead-ui", result: "win", playerLevel: 1, oppLevel: 4, now: 1 })');
    const lines = run(`battleResultLines(${JSON.stringify(res)}, ["Obsidrake", "Pixifly"])`);
    assert.ok(lines[0].startsWith('+'));
    assert.ok(lines.includes('Obsidrake reached Lv 2!') && lines.includes('Learned Clay Slam!'));
    assert.ok(lines.some((l) => l.startsWith('Win streak 1')));
  });
});
