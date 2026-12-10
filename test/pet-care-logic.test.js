'use strict';
// Petting and feeding the dragon (public/js/pet-care-logic.js), run in a vm without a browser.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ctx = vm.createContext({ Math, Number });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'pet-care-logic.js'), 'utf8'), ctx, { filename: 'pet-care-logic.js' });
const run = (code) => vm.runInContext(code, ctx);

describe('petCareReply', () => {
  it('answers every action with a line that fits a bubble, full or not', () => {
    for (const id of ['pet', 'feed', 'rest', 'wake']) for (const full of [false, true]) for (const n of [0, 1, 2, 3, 4, 9, -2, NaN]) {
      const t = run(`petCareReply(${JSON.stringify(id)}, ${full}, ${n})`);
      assert.ok(t.length > 0 && t.length <= 32, `${id}/${full}/${n}: "${t}"`);
    }
  });
  it('has a rest chip and a wake answer with its own icon', () => {
    assert.ok(run('petCareActionById("rest")'));
    assert.equal(run('petCareIcon("wake", false)'), run('PET_WAKE_ICON'));
    assert.ok(run('PET_WAKE_LABEL').length > 0);
  });
  it('turns food down when full, but still lets it be petted', () => {
    assert.ok(run('PET_CARE_REPLIES.full.includes(petCareReply("feed", true, 0))'));
    assert.ok(run('PET_CARE_REPLIES.pet.includes(petCareReply("pet", true, 0))'));
  });
  it('is empty for an unknown action', () => {
    assert.equal(run('petCareReply("kick", false, 0)'), '');
    assert.equal(run('petCareIcon("kick", false)'), '');
  });
});

describe('petCareReady', () => {
  it('waits for the cooldown', () => {
    assert.equal(run('petCareReady(undefined, 100)'), true);
    assert.equal(run('petCareReady(0, 100)'), true);
    assert.equal(run('petCareReady(1000, 1000 + PET_CARE_COOLDOWN_MS - 1)'), false);
    assert.equal(run('petCareReady(1000, 1000 + PET_CARE_COOLDOWN_MS)'), true);
  });
});

describe('petCareFull', () => {
  it('is full after enough meals within the window and hungry again later', () => {
    assert.equal(run('petCareFull([1000, 2000], 3000)'), false);
    assert.equal(run('petCareFull([1000, 2000, 3000], 4000)'), true);
    assert.equal(run('petCareFull([1000, 2000, 3000], 1000 + PET_FULL_MS + 1)'), false);
  });
  it('prunes old meals', () => {
    assert.equal(run('petCarePrune([1, 70000, 80000], 90000).length'), 2);
  });
  it('shows the sleepy icon for refused food only', () => {
    assert.notEqual(run('petCareIcon("feed", true)'), run('petCareIcon("feed", false)'));
    assert.equal(run('petCareIcon("pet", true)'), run('petCareIcon("pet", false)'));
  });
});
