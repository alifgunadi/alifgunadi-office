'use strict';
// The colour maths and gradient directions of the smooth shading (public/js/shading.js), run in a vm with a fake canvas context.

const { describe, it } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const fakeCtx = {
  createLinearGradient: (...a) => ({ kind: 'linear', a, stops: [], addColorStop(o, c) { this.stops.push([o, c]); } }),
  createRadialGradient: (...a) => ({ kind: 'radial', a, stops: [], addColorStop(o, c) { this.stops.push([o, c]); } }),
};
const page = vm.createContext({ Math, Map, Number, ctx: fakeCtx, TAU: Math.PI * 2 });
vm.runInContext(fs.readFileSync(path.join(__dirname, '..', 'public', 'js', 'shading.js'), 'utf8'), page, { filename: 'shading.js' });
const run = (code) => vm.runInContext(code, page);
const channels = (rgb) => rgb.match(/\d+/g).map(Number);

describe('shadeStops', () => {
  it('reads #rrggbb and rgb(r, g, b), and gives a lighter, the same and a darker colour', () => {
    for (const col of ['#3b82f6', 'rgb(59, 130, 246)']) {
      const s = run(`shadeStops(${JSON.stringify(col)})`);
      assert.deepEqual(channels(s.mid), [59, 130, 246]);
      const hi = channels(s.hi), lo = channels(s.lo);
      hi.forEach((v, i) => assert.ok(v >= [59, 130, 246][i], 'lit side is lighter'));
      lo.forEach((v, i) => assert.ok(v < [59, 130, 246][i], 'far side is darker'));
    }
  });

  it('cannot shade what is not a plain colour (rgba, names, gradients): it says null and the fill stays as it is', () => {
    for (const col of ['rgba(1,2,3,0.5)', 'red', '#fff', '']) assert.equal(run(`shadeStops(${JSON.stringify(col)})`), null, col);
    assert.equal(run('shadeStops({})'), null);
    assert.equal(run('shadeStops(null)'), null);
  });

  it('keeps white white at the lit end and black black at the dark end (clamped), and caches by colour and amount', () => {
    assert.deepEqual(channels(run("shadeStops('#ffffff').hi")), [255, 255, 255]);
    assert.deepEqual(channels(run("shadeStops('#000000').lo")), [0, 0, 0]);
    assert.equal(run("shadeStops('#336699') === shadeStops('#336699')"), true);
    assert.equal(run("shadeStops('#336699', 0.5) === shadeStops('#336699', 1)"), false);
  });

  it('a smaller amount is a gentler shade', () => {
    const strong = channels(run("shadeStops('#808080', 1).lo"))[0], gentle = channels(run("shadeStops('#808080', 0.5).lo"))[0];
    assert.ok(gentle > strong);
  });
});

describe('shadeLinear / shadeRadial', () => {
  it('return the colour untouched while no character is being drawn, for tiny shapes and for colours that cannot be shaded', () => {
    run('shading = false');
    assert.equal(run("shadeLinear('#3b82f6', 0, 0, 20, 20)"), '#3b82f6');
    run('shading = true');
    assert.equal(run("shadeLinear('#3b82f6', 0, 0, 20, 2)"), '#3b82f6');
    assert.equal(run("shadeLinear('rgba(1,2,3,0.5)', 0, 0, 20, 20)"), 'rgba(1,2,3,0.5)');
    assert.equal(run("shadeRadial('#3b82f6', 0, 0, 1, 1)"), '#3b82f6');
    run('shading = false');
  });

  it('light comes from the top left, and from the top left of the screen when the character is mirrored', () => {
    run('shading = true; shadeFlip = false');
    let g = run("shadeLinear('#3b82f6', 10, 20, 30, 50)");
    assert.deepEqual(g.a, [10, 20, 30, 50]);
    assert.equal(g.stops.length, 3);
    run('shadeFlip = true');
    g = run("shadeLinear('#3b82f6', 10, 20, 30, 50)");
    assert.deepEqual(g.a, [30, 20, 10, 50], 'x reversed, y still from the top');
    const r = run("shadeRadial('#3b82f6', 0, 0, 10, 10)");
    assert.ok(r.a[0] > 0, 'the highlight is on the right of the local space, which is the left of the screen');
    run('shading = false; shadeFlip = false');
  });
});

describe('shadeLimb', () => {
  const limb = (x0, y0, x1, y1, w = 5) => run(`shadeLimb('#3b82f6', ${x0}, ${y0}, ${x1}, ${y1}, ${w})`);
  it('puts the lit side of a vertical limb on the left, of a horizontal one on top', () => {
    run('shading = true; shadeFlip = false');
    let g = limb(0, 0, 0, 20);
    assert.ok(g.a[0] < g.a[2], 'starts (lit) on the left and ends on the right');
    g = limb(0, 0, 20, 0);
    assert.ok(g.a[1] < g.a[3], 'starts (lit) on top');
    g = limb(0, 20, 0, 0); // the same limb drawn the other way round
    assert.ok(g.a[0] < g.a[2], 'the direction of the stroke does not matter');
    run('shadeFlip = true');
    g = limb(0, 0, 0, 20);
    assert.ok(g.a[0] > g.a[2], 'mirrored: the lit side is on the local right');
    run('shading = false; shadeFlip = false');
  });

  it('leaves thin limbs and a zero-length one flat', () => {
    run('shading = true');
    assert.equal(limb(0, 0, 0, 20, 2), '#3b82f6');
    assert.equal(limb(5, 5, 5, 5), '#3b82f6');
    run('shading = false');
  });
});

describe('toon style', () => {
  it('is off by default (soft gradients: 3 colour stops), and on it cuts the light into hard bands (two stops at the same place)', () => {
    run('shading = true; shadeFlip = false; TOON_SHADING = false;');
    const soft = run("shadeLinear('#3b82f6', 0, 0, 20, 20)");
    assert.equal(soft.stops.length, 3);
    run('TOON_SHADING = true;');
    const toon = run("shadeLinear('#3b82f6', 0, 0, 20, 20)");
    assert.equal(toon.stops.length, 6);
    const edges = toon.stops.filter((s, i) => i > 0 && s[0] === toon.stops[i - 1][0]);
    assert.equal(edges.length, 2, 'two hard edges: light to colour, colour to shadow');
    run('TOON_SHADING = false; shading = false;');
  });
});
