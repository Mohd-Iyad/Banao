// Builds "pin 13 -> resistor -> LED -> GND" with only the mouse, then with only the keyboard, moves the LED and undoes everything.
// Run `npx vite --port 4805 --strictPort` first, then `node tests/editor/browser/run.mjs`.
import assert from 'node:assert/strict'
import { chromium } from 'playwright-core'

const browser = await chromium.launch({ channel: 'msedge', headless: true })
async function open() {
  const page = await browser.newPage({ viewport: { width: 966, height: 676 } }), errors = []; page.on('pageerror', e => errors.push(String(e)))
  await page.goto(`${process.argv[2] ?? 'http://127.0.0.1:4805'}/tests/editor/browser/index.html`); await page.waitForSelector('.ed-svg'); await page.waitForTimeout(200)
  const project = () => page.evaluate(() => { const { parts, wires } = window.store.project.value; return { parts, wires } })
  const works = () => page.evaluate(() => { const n = window.store.nets.value, gnd = ['GND.1', 'GND.2', 'GND.3'].some(g => n.joined('led1:K', `uno:${g}`)); return n.joined('uno:13', 'r1:1') && n.joined('r1:2', 'led1:A') && gnd && !n.joined('led1:A', 'led1:K') })
  const undoAll = async key => { let n = 0; while (await page.evaluate(() => window.store.canUndo.value)) { await key(); assert(n++ < 40) } assert.deepEqual(await project(), { parts: [], wires: [] }); return n }
  return { page, errors, project, works, undoAll }
}

async function mouse() {
  const { page, errors, project, works, undoAll } = await open(), m = page.mouse
  const at = ref => page.evaluate(ref => { const f = window.bridge.canvasBridge.value.find({ ref }); return [f.x, f.y] }, ref)
  const near = async (ref, dx, dy) => { const [x, y] = await at(ref), k = await page.evaluate(() => window.state.cam.value.k); return [x + dx * k, y + dy * k] }
  const tile = async type => { const t = page.locator(`[data-type=${type}]`); await t.scrollIntoViewIfNeeded(); const b = await t.boundingBox(); return [b.x + b.width / 2, b.y + 30] }
  const click = async p => { await m.move(...p, { steps: 4 }); await m.down(); await m.up() }
  const drag = async (a, b) => { await m.move(...a); await m.down(); await m.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 4 }); await m.move(...b, { steps: 4 }); await m.up() }
  await drag(await tile('uno'), [600, 170]); await click(await tile('breadboard')); await click([600, 520]); await click([930, 655]); await page.waitForTimeout(50)
  assert.deepEqual((await project()).parts.map(x => x.type), ['uno', 'breadboard'])
  await click(await tile('resistor')); await click(await near('bb1:h15', 2.7, 0.3)); await drag(await tile('led'), await near('bb1:g20', 0.6, -3.2))
  let p = await project(); assert.deepEqual(p.parts.slice(2).map(x => x.leads), [{ 1: 'bb1:h15', 2: 'bb1:h20' }, { A: 'bb1:g20', K: 'bb1:g21' }])
  await click(await at('uno:13')); await click(await at('bb1:j15')); await drag(await at('uno:GND.1'), await at('bb1:i21'))
  p = await project(); assert.deepEqual(p.wires.map(w => [w.from, w.to, w.color]), [['uno:13', 'bb1:j15', 'yellow'], ['uno:GND.1', 'bb1:i21', 'black']]); assert(await works())
  const body = await near('bb1:g20', 0.2, -4.4); await m.move(...body); await m.down(); await m.move(body[0] + 3, body[1] + 2); await m.up(); assert.deepEqual(await project(), p, 'a tiny drag moves nothing')
  await drag(body, await near('bb1:g20', 5.2, -4.4)); assert.deepEqual((await project()).parts[3].leads, { A: 'bb1:g25', K: 'bb1:g26' }); assert(!await works())
  const steps = await undoAll(() => page.keyboard.press('Control+z')); assert.equal(steps, 7); assert.deepEqual(errors, []); console.log('Mouse only: built, moved, undone in', steps, 'steps')
}

async function keyboard() {
  const { page, errors, project, works, undoAll } = await open(), key = async (...k) => { for (const x of k) await page.keyboard.press(x) }, type = s => page.keyboard.type(s)
  const onCanvas = () => page.evaluate(() => document.activeElement.classList.contains('ed')), onPart = () => page.evaluate(() => document.activeElement.dataset.part)
  for (let i = 0; !await onCanvas(); i++) { assert(i < 60); await key('Tab') }
  for (const name of ['uno', 'breadboard', 'resistor']) { await key('a'); await type(name); await key('Enter', 'Enter') }
  const { 2: end, 1: start } = (await project()).parts[2].leads, column = +/\d+$/.exec(end)[0], place = r => /:([a-j])(\d+)$/.exec(r)
  await key('a'); await type('led'); await key('Enter'); const rows = 'jihgfedcba', row = place(end)[1], goal = [...('abcde'.includes(row) ? 'dcb' : 'ghi')].find(x => x !== row)
  for (let i = 0; ; i++) { assert(i < 60); const m = place(await page.evaluate(() => window.state.outcome.value.lands[0] ?? '')); if (m && +m[2] === column && m[1] === goal) break; await key(!m ? 'ArrowDown' : +m[2] < column ? 'ArrowRight' : +m[2] > column ? 'ArrowLeft' : rows.indexOf(m[1]) < rows.indexOf(goal) ? 'ArrowDown' : 'ArrowUp') }
  await key('Enter'); const free = (await project()).parts[3].leads.K
  const other = r => { const [, row, n] = place(r); return (('abcde'.includes(row) ? 'abcde' : 'fghij').split('').find(x => x !== row)) + n }
  await key('w'); await type('uno 13'); await key('Tab'); await type(other(start)); await key('Enter'); await type('gnd'); await key('Tab'); await type(other(free)); await key('Enter', 'Escape')
  let p = await project(); assert.equal(p.wires.length, 2); assert.equal(p.wires[1].color, 'black'); assert(await works())
  for (let i = 0; await onPart() !== 'led1'; i++) { assert(i < 12); await key('Tab') }
  await key('g', 'ArrowRight', 'ArrowRight', 'Enter'); assert.equal(+place((await project()).parts[3].leads.A)[2], column + 2); assert(!await works())
  const steps = await undoAll(() => key('Control+z')); assert.equal(steps, 7); assert.deepEqual(errors, []); console.log('Keyboard only: built, moved, undone in', steps, 'steps')
}
try { await mouse(); await keyboard() } finally { await browser.close() }
