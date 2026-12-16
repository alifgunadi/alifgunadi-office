'use strict';
// Loads the pure duel scripts (public/js/battle-*.js) into one vm context, in page order, so tests can drive them without a browser.

const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const JS_DIR = path.join(__dirname, '..', 'public', 'js');

function loadBattle(files) {
  const ctx = vm.createContext({ Math, Number, JSON, Object, Array, Date, Set, Map, isFinite, isNaN, parseInt, String, Uint32Array });
  for (const f of files) vm.runInContext(fs.readFileSync(path.join(JS_DIR, f), 'utf8'), ctx, { filename: f });
  // Objects and arrays come back as plain copies from this realm so deepEqual works; raw() keeps the original value.
  const run = (code) => { const v = vm.runInContext(code, ctx); return v !== null && typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; };
  return { ctx, run, raw: (code) => vm.runInContext(code, ctx) };
}

module.exports = { loadBattle };
