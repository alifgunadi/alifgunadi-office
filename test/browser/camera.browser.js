'use strict';
// The camera: turning, zoom, walls, shortcuts, saved choices, minimize, pan and the minimap.

const assert = require('node:assert/strict');

const val = (page, expr) => page.evaluate(expr);
const readout = (page) => val(page, `document.getElementById('camera-readout').textContent`);
const click = (page, id) => val(page, `document.getElementById('${id}').click()`);

module.exports = [
  {
    name: 'camera: starts at 100% with the cutaway walls, and the card has the design controls',
    async run(page) {
      assert.equal(await readout(page), '100%');
      assert.equal(await val(page, `camera.walls`), 'cut');
      const r = JSON.parse(await val(page, `JSON.stringify({
        zoom: document.getElementById('cam-zoom-out').getBoundingClientRect().height, card: document.getElementById('camera').getBoundingClientRect().width,
        walls: [...document.querySelectorAll('#camera-walls [role=radio]')].map(b => b.textContent + ':' + b.getAttribute('aria-checked')),
        group: document.getElementById('camera').getAttribute('aria-label'), range: document.getElementById('cam-zoom').getAttribute('aria-valuetext') })`));
      assert.deepEqual([r.zoom, r.card], [40, 216]);
      assert.deepEqual(r.walls, ['Up:false', 'Cut:true', 'Down:false']);
      assert.equal(r.group, 'Camera');
      assert.equal(r.range, '100%');
    },
  },
  {
    name: 'camera: shortcuts +/- zoom, 0 resets, and typing in a field is left alone',
    async run(page) {
      await val(page, `document.body.focus()`);
      await page.key('+', { text: '+' });
      assert.equal(await readout(page), '130%');
      await page.key('-', { text: '-' }); await page.key('-', { text: '-' });
      assert.equal(await readout(page), '80%');
      await page.key('0', { text: '0' });
      assert.equal(await readout(page), '100%');
      // a text field must not trigger them
      await val(page, `(() => { const i = document.createElement('input'); i.id = 'tmp-input'; document.body.append(i); i.focus(); return true; })()`);
      await page.key('+', { text: '+' });
      assert.equal(await readout(page), '100%', 'typing + in an input must not zoom');
      await val(page, `document.getElementById('tmp-input').remove()`);
    },
  },
  {
    name: 'camera: the wall modes are a radio group with arrow keys, and change the drawn walls',
    async run(page) {
      // one canvas pixel in the middle of the back wall's roof (the town look draws the plan straight from the front)
      const roof = `(() => { const f = pj(layout.W / 2, T_WALL, 0), x = Math.round(f[0] * dpr * sc), y = Math.round((f[1] - 42 * STATION_PX) * dpr * sc); return [...canvas.getContext('2d').getImageData(x, y, 1, 1).data].join(','); })()`;
      const cutRoof = await val(page, roof);
      assert.equal(await val(page, `layout.items.some((it) => it.wall && it.h === WH)`), false, 'Cut: the walls between rooms are low');
      await val(page, `document.querySelector('#camera-walls [aria-checked=true]').focus()`);
      await page.key('ArrowRight');
      assert.equal(await val(page, `camera.walls`), 'down');
      await page.waitFor(`layout.walls === 'down'`);
      assert.notEqual(await val(page, roof), cutRoof, 'Down: the back wall loses its roof');
      await page.key('ArrowLeft'); await page.key('ArrowLeft');
      assert.equal(await val(page, `camera.walls`), 'up');
      await page.waitFor(`layout.walls === 'up'`);
      assert.equal(await val(page, roof), cutRoof, 'Up: the back wall keeps its roof');
      assert.equal(await val(page, `layout.items.some((it) => it.wall && it.h === WH)`), true, 'Up: the other walls stand up');
      assert.equal(await val(page, `document.querySelector('#camera-walls [aria-checked=true]').dataset.walls`), 'up');
      assert.equal(await val(page, `document.querySelectorAll('#camera-walls [tabindex="0"]').length`), 1, 'roving tabindex');
    },
  },
  {
    name: 'camera: choices are saved per browser and restored after a reload',
    async run(page) {
      await page.key('+', { text: '+' });
      await click(page, 'camera-min');
      await page.evaluate('location.reload(); true');
      await page.sleep(1500);
      await page.waitFor(`document.getElementById('conn') && document.getElementById('conn').textContent === 'connected'`, 15000);
      assert.equal(await readout(page), '130%');
      assert.equal(await val(page, `document.getElementById('camera').classList.contains('is-min')`), true);
    },
  },
  {
    name: 'camera: bad saved values fall back to the defaults',
    async run(page) {
      await val(page, `localStorage.setItem('alifgunadi-office.camera', '{"rot":9,"zoom":2,"walls":"x"}'); true`);
      await page.evaluate('location.reload(); true');
      await page.sleep(1500);
      await page.waitFor(`document.getElementById('conn') && document.getElementById('conn').textContent === 'connected'`, 15000);
      assert.equal(await readout(page), '100%');
      await val(page, `localStorage.removeItem('alifgunadi-office.camera'); true`);
    },
  },
  {
    name: 'camera: minimize turns the card into a chip, keeps the shortcuts and announces state to assistive tech',
    async run(page) {
      const b = () => val(page, `JSON.stringify({ exp: document.getElementById('camera-min').getAttribute('aria-expanded'), label: document.getElementById('camera-min').getAttribute('aria-label'), bodyHidden: document.getElementById('camera-body').getAttribute('aria-hidden') === 'true', w: Math.round(document.getElementById('camera').getBoundingClientRect().width) })`).then(JSON.parse);
      await click(page, 'camera-min');
      await page.sleep(350); // the fold is animated (app.css)
      let s = await b();
      assert.deepEqual([s.exp, s.label, s.bodyHidden], ['false', 'Open camera', true]);
      assert.ok(s.w <= 190, 'chip is the 190px chip of the design: ' + s.w);
      await val(page, `document.body.focus()`);
      await page.key('+', { text: '+' });
      assert.equal(await readout(page), '130%', 'shortcuts still work when minimized');
      await page.key('0', { text: '0' });
      await click(page, 'camera-min');
      await page.sleep(350);
      s = await b();
      assert.deepEqual([s.exp, s.label, s.bodyHidden], ['true', 'Minimize camera', false]);
    },
  },
  {
    name: 'camera: zoom 130% overflows the stage, shows the minimap, and the minimap pans',
    async run(page) {
      await page.key('+', { text: '+' });
      await page.waitFor(`stage.scrollWidth > stage.clientWidth + 1`);
      await page.waitFor(`!document.querySelector('.minimap-card').hidden`);
      const before = await val(page, `stage.scrollLeft`);
      const moved = await val(page, `(() => { const r = document.getElementById('minimap').getBoundingClientRect();
        document.getElementById('minimap').dispatchEvent(new PointerEvent('pointerdown', { clientX: r.right - 4, clientY: r.top + r.height / 2, pointerId: 1, bubbles: true }));
        return stage.scrollLeft; })()`);
      assert.ok(moved > before, `minimap click scrolled ${before} -> ${moved}`);
      // the agent pop-up floats above its character and only one card is open at a time
      await val(page, `openAgentCard('lead-qa'); true`);
      assert.equal(await val(page, `document.getElementById('pet-card').hidden`), true);
      await val(page, `closeAgentCard(); true`);
      await page.key('0', { text: '0' });
      await page.waitFor(`document.querySelector('.minimap-card').hidden`);
    },
  },
  {
    name: 'camera: zooming in from the fitted view stays centred, and a half turn at 130% mirrors the view instead of jumping to a corner',
    async run(page) {
      await page.key('+', { text: '+' });
      await page.waitFor(`stage.scrollWidth > stage.clientWidth + 1`);
      await page.sleep(300);
      const centre = () => val(page, `(stage.scrollLeft + stage.clientWidth / 2) / stage.scrollWidth`);
      assert.ok(Math.abs((await centre()) - 0.5) < 0.05, 'centred after zooming in');
      await val(page, `stage.scrollLeft = stage.scrollWidth * 0.3; true`);
      const fx = await centre();
      await page.key('e', { text: 'e' }); await page.key('e', { text: 'e' }); // a half turn: the floor is the same size, seen from the other side
      await page.sleep(500);
      const after = await centre();
      assert.ok(Math.abs(after - fx) < 0.08, `centre ${fx.toFixed(3)} -> ${after.toFixed(3)}`);
    },
  },
  {
    name: 'camera: the canvas backing store never exceeds the pixel budget, even at 130% on a dense screen',
    async run(page) {
      await page.key('+', { text: '+' });
      await page.sleep(400);
      const px = await val(page, `canvas.width * canvas.height`);
      assert.ok(px <= 16.5e6, 'pixels ' + px);
    },
  },
  {
    name: 'camera: dragging the floor pans when zoomed, and a plain click does not move it',
    async run(page) {
      await page.key('+', { text: '+' });
      await page.waitFor(`stage.scrollWidth > stage.clientWidth + 1`);
      await val(page, `stage.scrollLeft = 100; true`);
      const x0 = await val(page, `stage.scrollLeft`);
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 500, y: 400, button: 'left', clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 560, y: 400, button: 'left', buttons: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 560, y: 400, button: 'left', clickCount: 1 });
      const x1 = await val(page, `stage.scrollLeft`);
      assert.ok(x1 < x0, `dragged right so the view moved left: ${x0} -> ${x1}`);
      await page.send('Input.dispatchMouseEvent', { type: 'mousePressed', x: 500, y: 400, button: 'left', clickCount: 1 });
      await page.send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: 502, y: 400, button: 'left', clickCount: 1 });
      assert.equal(await val(page, `stage.scrollLeft`), x1, 'a 2px wobble is a click, not a drag');
    },
  },
];
