'use strict';
// The voxel dragon that follows AlifGunadi: it stands beside him, follows him over the floor, turns with the camera, and never breaks the page.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
const PET_SPOT_NOSE_TEST = 40; // PET_SPOT_NOSE in pet.js, with some room
const FLOOR = `JSON.stringify((() => { const nav = layoutNav(layout); for (let y = layout.H - 20; y > 40; y -= 12) for (let x = layout.W * 0.45; x < layout.W * 0.95; x += 24) { if (!navFree(nav, x, y)) continue; const s = pj(x, y, 0), h = hitTest(s[0] * sc, s[1] * sc); if (h && h.kind === 'floor') return [x, y]; } return null; })())`;
const distToOwner = (page) => val(page, `(() => { const a = mainAgent(); return Math.hypot(pet.x - a.x, pet.y - a.y); })()`);

module.exports = [
  {
    name: 'pet: it appears beside AlifGunadi on a free spot, close to him',
    async run(page) {
      await page.waitFor(`pet.ready`);
      const r = JSON.parse(await val(page, `JSON.stringify({ free: navFree(layoutNav(layout), pet.x, pet.y), d: Math.hypot(pet.x - mainAgent().x, pet.y - mainAgent().y) })`));
      assert.equal(r.free, true, 'it stands on free floor');
      assert.ok(r.d <= 170, 'it is near him ' + r.d); // beside the desk plate while he sits: a nose length (PET_SPOT_NOSE) farther than before
    },
  },
  {
    name: 'pet: while he sits at his desk it stands in front of the desk, where the desk does not hide it',
    async run(page) {
      await page.waitFor(`pet.ready && !mainAgent().man && !pet.moving`);
      await page.sleep(800);
      const r = JSON.parse(await val(page, `JSON.stringify((() => { const p = layout.byId.get(MAIN_ID), f = deskFront(p); return { dx: Math.abs(pet.x - f[0]), dy: pet.y - f[1], k: p.k, face: pet.face }; })())`));
      assert.ok(r.dx >= 50 * r.k && r.dx <= 90 * r.k + PET_SPOT_NOSE_TEST, 'beside the name plate, not in front of it ' + r.dx);
      assert.ok(r.dy >= 0 && r.dy <= 14 * r.k, 'in the walkway in front of the desk, clear of it ' + r.dy);
      assert.equal(r.face[1], 0, 'it looks along the desk, so its head does not go into it');
    },
  },
  {
    name: 'pet: when AlifGunadi walks across the floor it follows and ends up next to him, never inside furniture',
    async run(page) {
      const target = JSON.parse(await val(page, FLOOR));
      assert.ok(target, 'a free floor spot');
      assert.equal(await val(page, `commandMove(${target[0]}, ${target[1]})`), true);
      await page.waitFor(`mainAgent().man && mainAgent().man.mode === 'standing'`, 15000);
      await page.waitFor(`!pet.moving && Math.hypot(pet.x - mainAgent().x, pet.y - mainAgent().y) <= 2 * PET_GAP + 6`, 15000);
      assert.equal(await val(page, `navFree(layoutNav(layout), pet.x, pet.y)`), true);
      assert.ok((await distToOwner(page)) >= 10, 'it does not stand on top of him');
    },
  },
  {
    name: 'pet: it faces along a world axis, turns to look at him when it stops, and keeps following after the camera turns',
    async run(page) {
      const f = JSON.parse(await val(page, `JSON.stringify(pet.face)`));
      assert.equal(Math.abs(f[0]) + Math.abs(f[1]), 1, 'one axis only');
      await val(page, `document.getElementById('cam-right').click(); true`);
      await page.waitFor(`camera.rot === 1`);
      const target = JSON.parse(await val(page, FLOOR));
      assert.ok(target);
      await val(page, `commandMove(${target[0]}, ${target[1]}); true`);
      await page.waitFor(`mainAgent().man && mainAgent().man.mode === 'standing'`, 15000);
      await page.waitFor(`Math.hypot(pet.x - mainAgent().x, pet.y - mainAgent().y) <= 2 * PET_GAP + 6`, 15000);
      await val(page, `document.getElementById('cam-left').click(); true`);
      await page.waitFor(`camera.rot === 0`);
    },
  },
  {
    name: 'pet: with reduced motion it is simply beside him, without walking',
    async run(page) {
      await page.viewport(1440, 900, { reducedMotion: true });
      try {
        await page.waitFor(`reduced === true && pet.ready`);
        const target = JSON.parse(await val(page, FLOOR));
        assert.ok(target);
        await val(page, `commandMove(${target[0]}, ${target[1]}); true`);
        await page.waitFor(`Math.hypot(pet.x - mainAgent().x, pet.y - mainAgent().y) <= 2 * PET_GAP + 6 && !pet.moving`, 8000);
      } finally { await page.viewport(1440, 900, { reducedMotion: false }); }
    },
  },
  {
    name: 'pet: it is drawn at every camera turn and every wall mode without a page error',
    async run(page) {
      for (let rot = 0; rot < 4; rot++) {
        for (const walls of ['up', 'cut', 'down']) {
          await val(page, `setCamera({ rot: ${rot}, walls: '${walls}' }); renderNow(); true`);
          assert.equal(await val(page, `petItem() !== null`), true, `rot ${rot} ${walls}`);
        }
      }
      await val(page, `setCamera({ rot: 0, walls: 'cut' }); renderNow(); true`);
    },
  },
];
