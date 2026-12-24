// Plays lessons from start to end in a real browser, by mouse and keyboard only, like a student who reads every word.
//   npx vite build --outDir .scratch/x/site && npx vite preview --outDir .scratch/x/site --port 4813
//   node tests/browser/lessons.mjs first-light push-button [--url=http://localhost:4813/] [--shots=.scratch/x] [--size=1366x720] [--quick]
// It answers wrong first, opens every hint, repairs by hand and types the code. Anything unexpected is printed with "!!" and ends in exit code 1.
import { mkdirSync } from 'node:fs'
import { chromium } from 'playwright-core'
import { createServer } from 'vite'

const flag = (name, or) => process.argv.find(a => a.startsWith(`--${name}=`))?.split('=')[1] ?? or
const url = flag('url', 'http://localhost:4813/'), shots = flag('shots', ''), [W, H] = flag('size', '1366x720').split('x').map(Number), quick = process.argv.includes('--quick')
const wanted = process.argv.slice(2).filter(a => !a.startsWith('--'))

// The lesson data says what to do. Only the text and the wanted circuits are read from it, never the running page's store.
const vite = await createServer({ configFile: false, logLevel: 'error', server: { middlewareMode: true, ws: false, watch: null }, optimizeDeps: { noDiscovery: true, include: [] }, appType: 'custom' })
const load = f => vite.ssrLoadModule(f)
const data = await load('/src/lessons/data/index.ts'), { PARTS } = await load('/src/parts/index.ts'), { refPos, placeOf, turn } = await load('/src/model/geometry.ts'), { finishedCircuit } = await load('/src/lessons/build.ts'), { rotate } = await load('/src/editor/ops.ts')
const all = Object.values(data).flatMap(v => Array.isArray(v) ? v : v?.steps ? [v] : []).filter((l, i, a) => l?.steps && a.findIndex(x => x.id === l.id) === i)
await vite.close()
if (shots) mkdirSync(shots, { recursive: true })

/** What the student types into the box under the Serial monitor */
const SENDS = { 'talk run': ['r', 'g'], 'talk measure': ['U'] }
const browser = await chromium.launch({ channel: 'msedge', headless: true })
let bad = 0
const oops = t => { bad++; console.log(`  !! ${t}`) }

async function play(l) {
  const page = await browser.newPage({ viewport: { width: W, height: H } }), { mouse, keyboard } = page, t0 = Date.now()
  page.on('pageerror', e => oops(`page error: ${String(e.stack).slice(0, 300)}`)); page.on('console', m => m.type() === 'error' && oops(`console: ${m.text().slice(0, 300)}`))
  const wait = ms => page.waitForTimeout(ms), say = t => console.log(`  ${t}`)
  let n = 0, circuit = l.start, knob
  const body = async () => (await page.locator('.steps .now .body').innerText()).replace(/\s*\n\s*/g, ' / ')
  /** World position (hole spacings) to page pixels, from the picture's own transform */
  const toPage = ([x, y]) => page.evaluate(([x, y]) => { const g = document.querySelector('.ed-svg > g'), m = g.getScreenCTM(); return [m.a * x * 10 + m.e, m.d * y * 10 + m.f] }, [x, y])
  const spot = async r => toPage(refPos(circuit, PARTS, r))
  const drag = async (a, b) => { await mouse.move(...a); await mouse.down(); await mouse.move((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, { steps: 5 }); await mouse.move(...b, { steps: 6 }); await mouse.up() }
  const click = async a => { await mouse.move(...a, { steps: 4 }); await mouse.down(); await mouse.up() }
  const guide = () => page.evaluate(() => {
    const box = e => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }
    const seen = [...document.querySelectorAll('.left h2, .steps .now .body > *, .ed-panel, .ed-sym, .ed-why, .ed-bar, .run, .cm-line')].map(e => ({ ...box(e), what: `${e.className || e.tagName} "${e.textContent.slice(0, 24)}"` })).filter(b => b.w)
    return { labels: [...document.querySelectorAll('.guide .point')].map(e => ({ ...box(e), text: e.textContent })), rings: [...document.querySelectorAll('.ed-lit, .guide .ring')].map(box), seen, w: innerWidth, h: innerHeight }
  })
  const over = (a, b) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  /** A picture, and a check that no pointer is cut off or lies on something that must be read */
  async function look(name, want = true) {
    await wait(1000); const g = await guide(); n++
    if (want && !g.rings.length) oops(`${name}: nothing is pointed at`)
    for (const b of g.labels) {
      if (b.x < 0 || b.y < 0 || b.x + b.w > g.w || b.y + b.h > g.h) oops(`${name}: label "${b.text}" is cut off`)
      for (const s of g.seen) if (over(b, s) > (s.what.startsWith('cm-line') ? 400 : 60)) oops(`${name}: label "${b.text}" lies on ${s.what}`)
      for (const o of g.labels) if (o !== b && over(b, o) > 20) oops(`${name}: labels "${b.text}" and "${o.text}" overlap`)
    }
    for (const r of g.rings) if (r.x < 0 || r.y < 0 || r.x + r.w > g.w || r.y + r.h > g.h) oops(`${name}: a ring is cut off`)
    if (shots) await page.screenshot({ path: `${shots}/${l.n}${l.kind === 'challenge' ? 'c' : ''}-${String(n).padStart(2, '0')}-${name}${W > 1400 ? '-big' : ''}.png` })
    return g
  }
  const passed = (ms = 4000) => page.waitForSelector('.steps .now [data-next]', { timeout: ms }).then(() => true, () => false)
  const go = async () => { await page.click('.steps .now [data-next]'); await wait(150) }
  const running = async () => await page.innerText('[data-guide=run]') === 'Stop'
  const run = async () => { if (await running()) await page.click('[data-guide=run]'); await page.click('[data-guide=run]') }
  /** Runs and waits for the verdict. Gives what the page said, or null when it passed. */
  async function verdict(what) {
    await run(); const at = Date.now(); await wait(30)
    await page.waitForFunction(() => document.querySelector('.steps .now .no, .steps .now [data-next]') && !document.querySelector('.steps .now .body')?.textContent.includes('Testing your circuit') || document.querySelector('.steps .now .body')?.textContent.includes('small mistake'), null, { timeout: 25000 }).catch(() => oops(`${what}: no verdict after 25 s`))
    const ms = Date.now() - at; say(`${what}: checked in ${(ms / 1000).toFixed(1)} s`); if (ms > 7000) oops(`${what}: the check took ${(ms / 1000).toFixed(1)} s`)
    if (await page.locator('.steps .now [data-next]').count()) return null
    return await page.locator('.steps .now .no').count() ? page.innerText('.steps .now .no') : body()
  }
  const code = async () => (await page.locator('.cm-line').allTextContents()).join('\n')
  const same = (a, b) => a.replace(/\s+/g, '') === b.replace(/\s+/g, '')
  /** Types the difference between the code on the page and `text`, line by line */
  async function type(text) {
    await page.locator('.cm-content').click(); await keyboard.press('Control+Home'); await wait(150) // all lines from the top, or the first ones are not on the page
    const a = (await code()).trimEnd().split('\n'), b = text.trimEnd().split('\n'), eq = (x, y) => x?.trim() === y?.trim()
    const L = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0)) // longest common lines
    for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) L[i][j] = eq(a[i], b[j]) ? L[i + 1][j + 1] + 1 : Math.max(L[i + 1][j], L[i][j + 1])
    const hunks = []; let i = 0, j = 0
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && eq(a[i], b[j])) { i++; j++; continue }
      const h = { at: i, cut: 0, add: [] }; while ((i < a.length || j < b.length) && !(i < a.length && j < b.length && eq(a[i], b[j]))) if (j < b.length && (i >= a.length || L[i][j + 1] >= L[i + 1][j])) h.add.push(b[j++].trim()); else { h.cut++; i++ }
      // Two changes close together are typed as one piece, like the lines in an example
      const last = hunks.at(-1), gap = last ? h.at - last.at - last.cut : 9
      if (gap < 4) { const kept = a.slice(h.at - gap, h.at).map(x => x.trim()); last.add.push(...kept, ...h.add); last.cut += gap + h.cut } else hunks.push(h)
    }
    const line = k => page.locator('.cm-line').nth(k)
    for (const h of hunks.reverse()) {
      if (h.cut) {
        await line(h.at).click(); await keyboard.press('Home'); for (let k = 1; k < h.cut; k++) await keyboard.press('Shift+ArrowDown'); await keyboard.press('Shift+End')
        if (!h.add.length) { await keyboard.press('Delete'); await keyboard.press('Backspace') }
      } else if (!h.at) { await line(0).click(); await keyboard.press('Home'); await keyboard.press('Enter'); await keyboard.press('ArrowUp') } else { await line(h.at - 1).click(); await keyboard.press('End'); await keyboard.press('Enter') }
      for (let k = 0; k < h.add.length; k++) { if (k) await keyboard.press('Enter'); await keyboard.type(h.add[k], { delay: 4 }) }
    }
    await keyboard.press('Escape'); const now = await code(); if (!same(now, text)) oops(`typing gave other code than typed:\n${now}`)
  }
  /** Sets a slider, a knob or a button to the middle of what a step waits for */
  async function control(e) {
    const [id, key] = e.control.split('.'), part = circuit.parts.find(p => p.id === id), def = PARTS[part.type], c = def.controls.find(x => x.id === key)
    if (c.kind === 'press') { const g = await page.locator(`[data-part="${id}"]`).boundingBox(); await mouse.move(g.x + g.width / 2, g.y + g.height / 2); await mouse.down(); return true }
    const lo = e.above ?? c.min, hi = e.below ?? c.max, to = (lo + hi) / 2, card = page.locator(`.sensors [data-guide="control:${id}.${key}"]`), slide = card.filter({ has: page.locator('input[type=range]') })
    if (e.is !== undefined && await card.count()) { await card.locator('button, input').first().click(); return false }
    if (await slide.count()) await slide.scrollIntoViewIfNeeded()
    if (await slide.count()) {
      const b = await slide.locator('input').boundingBox(), v = +await slide.locator('input').inputValue(), x = u => b.x + 9 + (b.width - 18) * (u - c.min) / (c.max - c.min)
      await drag([x(v), b.y + b.height / 2], [x(to), b.y + b.height / 2])
      return false
    }
    const grab = def.grab.find(x => x.control === key), pl = placeOf(circuit, PARTS, part), d = turn([grab.at[0] - def.anchor[0], grab.at[1] - def.anchor[1]], pl.deg), m = await toPage([pl.x + d[0], pl.y + d[1]])
    // Turn the knob: a drag round its middle, 270 degrees from end to end
    const R = 16, turnTo = async (from, to) => { const a = u => (135 + 270 * u) * Math.PI / 180; await mouse.move(m[0] + R * Math.cos(a(from)), m[1] + R * Math.sin(a(from))); await mouse.down(); for (let k = 1; k <= 12; k++) { const u = from + (to - from) * k / 12; await mouse.move(m[0] + R * Math.cos(a(u)), m[1] + R * Math.sin(a(u))) } await mouse.up() }
    await turnTo(knob ?? c.default, to); knob = to
    return false
  }
  const controlsIn = e => 'control' in e ? [e] : [...(e.all ?? []), ...(e.any ?? [])].flatMap(controlsIn)

  console.log(`\n${l.n}. ${l.title} (${l.id}) at ${W}x${H}`)
  await page.goto(url); await page.getByRole('button', { name: "Let's build" }).click({ timeout: 60000 }); await page.getByRole('button', { name: /^Workshop/ }).click()
  await page.locator('.lcard, .chal button').filter({ has: page.getByText(l.title, { exact: true }) }).first().click(); await page.waitForSelector('.ed-svg [data-part]')

  for (const [i, st] of l.steps.entries()) {
    const name = `${i + 1}${st.kind}`; say(`-- ${name}`)
    if (st.kind === 'predict') {
      await look(name); await page.locator('[data-choices] button').nth((st.answer + 1) % st.choices.length).click()
      await look(`${name}-wrong`); if (!(await body()).includes('Good try')) oops('no kind word after a wrong guess'); await go()
    }
    if (st.kind === 'build') {
      for (const [k, t] of st.tasks.entries()) {
        const g = await look(`${name}-${k + 1}`), ends = [t.wire[0], t.wire[1]]
        for (const [m, r] of ends.entries()) { const [x, y] = await spot(r), ring = g.rings[m]; if (!ring || Math.hypot(ring.x + ring.w / 2 - x, ring.y + ring.h / 2 - y) > 4) oops(`${name}: ring ${m + 1} is not on ${r}`) }
        const [a, b] = [await spot(ends[0]), await spot(ends[1])]
        if (k % 2) await drag(a, b); else { await click(a); if (!k) await look(`${name}-half`); await click(await spot(ends[1])) }
        await wait(250); if (await page.locator('.steps .now .tasks li.did').count() !== k + 1) oops(`${name}: wire ${k + 1} was not accepted`)
      }
      if (!await passed()) oops(`${name}: not passed`); circuit = finishedCircuit(l); await look(`${name}-done`); await go()
    }
    if (st.kind === 'run' || st.kind === 'measure') {
      await look(name); if (!await running()) await run()
      await page.waitForSelector('.status.live', { timeout: 30000 }).catch(() => oops(`${name}: never started`))
      if (st.point.at.el === 'restart') { // save a number with every knob and button there is, then Restart
        for (const p of [...circuit.parts].sort((a, b) => a.type === 'button' ? 1 : b.type === 'button' ? -1 : 0)) for (const c of PARTS[p.type].controls) if (['potentiometer', 'button'].includes(p.type)) if (await control(c.kind === 'press' ? { control: `${p.id}.${c.id}` } : { control: `${p.id}.${c.id}`, above: 0.6 })) { await wait(400); await mouse.up(); await wait(400) }
        await look(`${name}-saved`); await page.click('[data-guide=restart]')
      } else if (st.point.at.el === 'run' && !await passed(250)) { await look(`${name}-on`); await run() }
      if (!await passed(st.point.at.el ? 4000 : 250)) {
        await look(`${name}-on`); for (const t of SENDS[`${l.id} ${st.kind}`] ?? []) { await page.locator('.serial-send input').click(); await keyboard.type(t); await page.locator('.serial-send button').click(); await wait(400) }
        let held = false; const at = Date.now()
        const here = PARTS[circuit.parts.find(p => p.id === st.point.at.part)?.type]?.controls.find(c => c.kind === 'press'), list = controlsIn(st.until)
        if (here && st.until.all?.length > 1 && !list.length) { // "press both buttons, one after the other"
          const kind = circuit.parts.find(p => p.id === st.point.at.part).type, same = circuit.parts.filter(p => p.type === kind).slice(0, -1)
          for (const p of same) { await control({ control: `${p.id}.${here.id}` }); await wait(700); await mouse.up() }
          held = await control({ control: `${circuit.parts.filter(p => p.type === kind).at(-1).id}.${here.id}` })
        } else for (const c of list.length || !here ? list : [{ control: `${st.point.at.part}.${here.id}` }]) held = await control(c) || held
        if (here && !list.length) for (let k = 0; k < 4 && !await passed(250); k++) { await mouse.up(); await wait(500); held = await control({ control: `${st.point.at.part}.${here.id}` }) } // "a few times"
        const turn = !list.length && PARTS[circuit.parts.find(p => p.id === st.point.at.part)?.type]?.controls.find(c => c.kind === 'slider')
        if (turn) for (let k = 0; k <= 60 && !await passed(200); k++) await control({ control: `${st.point.at.part}.${turn.id}`, above: turn.min + (turn.max - turn.min) * k / 60, below: turn.min + (turn.max - turn.min) * k / 60 }) // turns until the page is happy, as a student does
        const ok = await passed(9000); if (held) { await look(`${name}-held`); await mouse.up() }
        if (!ok) { oops(`${name}: did not pass`); await look(`${name}-stuck`); return page.close() } say(`${name}: passed ${((Date.now() - at) / 1000).toFixed(1)} s after the action`)
      }
      await look(`${name}-done`); await go()
    }
    if (st.kind === 'read') {
      for (let k = 0; k < st.parts.length; k++) { const g = await look(`${name}-${k + 1}`); if (!g.labels.length) oops(`${name}: part ${k + 1} has no label`); await page.click('.steps .now .pair .main') }
      await look(`${name}-quiz`); await page.locator('[data-choices] button').nth((st.quiz.answer + 1) % st.quiz.choices.length).click(); await look(`${name}-wrong`)
      // No second guess: the lines come first
      if (!await page.locator('[data-choices] button').nth(st.quiz.answer).isDisabled()) oops(`${name}: can be guessed`)
      await page.getByRole('button', { name: 'Read the lines again' }).click(); for (let k = 0; k < st.parts.length; k++) await page.getByRole('button', { name: /^(Next part|I am ready)$/ }).click()
      await page.locator('[data-choices] button').nth(st.quiz.answer).click(); await look(`${name}-right`); await go()
    }
    if (st.kind === 'fix') {
      const from = structuredClone(st.broken.project ?? circuit), own = circuit; circuit = from; await look(name, false)
      const no = await verdict(`${name} before the repair`); if (no === null) oops(`${name}: passes without a repair`); else say(`it said: ${no}`); await look(`${name}-no`, false)
      for (let k = 0; k < (quick ? 0 : 3); k++) { await page.getByRole('button', { name: /hint$/ }).click({ timeout: 30000 }); await look(`${name}-hint${k + 1}`) }
      if (await running()) { await page.click('[data-guide=run]'); await wait(600) }
      if (st.answer.code) await type(st.answer.code)
      if (st.answer.project) {
        const to = st.answer.project
        for (const w of from.wires) { // every wire end that is somewhere else in the answer
          const v = to.wires.find(x => x.id === w.id); if (!v) continue
          for (const end of ['from', 'to']) if (w[end] !== v[end]) {
            const there = from.wires.find(x => x.id > w.id && [x.from, x.to].includes(v[end])) // two ends that change places: the other one waits in an empty hole
            if (there) { await drag(await spot(v[end]), await spot(`${v[end].split(':')[0]}:g29`)); await wait(200); const e2 = there.from === v[end] ? 'from' : 'to'; there[e2] = `${v[end].split(':')[0]}:g29` }
            await drag(await spot(w[end]), await spot(v[end])); await wait(200) }
        }
        for (const p of from.parts) {
          const q = to.parts.find(x => x.id === p.id), moved = Object.keys(p.leads ?? {}).filter(k => p.leads[k] !== q.leads[k]); if (!moved.length) continue
          if (moved.length === 1) await drag(await spot(p.leads[moved[0]]), await spot(q.leads[moved[0]]))
          else { const b = await page.locator(`[data-part="${p.id}"]`).boundingBox(); await click([b.x + b.width / 2, b.y + b.height / 2]); await wait(200); await look(`${name}-chosen`, false)
            const way = x => { const [u, v] = moved.map(k => refPos(circuit, PARTS, x.leads[k])); return Math.round(Math.atan2(v[1] - u[1], v[0] - u[0]) * 180 / Math.PI + 360) % 360 }
            let now = p, turned = circuit, times = 0
            while (way(now) !== way(q) && times < 4) { await page.click('.ed-bar [data-act=rotate]'); await wait(200); times++; turned = rotate(turned, PARTS, p.id).project; now = turned.parts.find(x => x.id === p.id) }
            say(`${name}: Rotate clicked ${times} times`); await look(`${name}-turned`, false)
            const c = await page.locator(`[data-part="${p.id}"]`).boundingBox(), m = [c.x + c.width / 2, c.y + c.height / 2]
            const a = await spot(now.leads[moved[0]]), z = await spot(q.leads[moved[0]]); if (Math.hypot(a[0] - z[0], a[1] - z[1]) > 2) { say(`${name}: Rotate moved ${p.id} to ${Object.values(now.leads)}, so it must be dragged too`); await drag(m, [m[0] + z[0] - a[0], m[1] + z[1] - a[1]]) } }
        }
      }
      await wait(300); await look(`${name}-repaired`, false)
      const r = await verdict(`${name} after the repair`); if (r !== null) { oops(`${name}: the repair was refused: ${r}`); await look(`${name}-stuck`); break } else { await look(`${name}-done`); await go() }
      circuit = st.unseen ? st.answer.project ?? own : own
    }
    if (st.kind === 'change') for (const [k, e] of st.edits.entries()) {
      const g = await look(`${name}-${k + 1}`); if (!g.labels.length) oops(`${name}: change ${k + 1} has no pointer`)
      const no = await verdict(`${name}-${k + 1} without a change`); if (no === null) { oops(`${name}-${k + 1}: passes without a change`); await go(); continue } say(`it said: ${no}`)
      await type(e.answer); await look(`${name}-${k + 1}-typed`)
      const r = await verdict(`${name}-${k + 1}`); if (r !== null) { oops(`${name}: change ${k + 1} was refused: ${r}`); await look(`${name}-stuck`); return page.close() }
      await look(`${name}-${k + 1}-done`); await go()
    }
    if (st.kind === 'challenge') {
      await look(name, false); const no = await verdict(`${name} without an answer`); if (no === null) oops(`${name}: passes without an answer`); else say(`it said: ${no}`)
      for (let k = 0; k < (quick ? 0 : 3); k++) { await page.getByRole('button', { name: /hint$/ }).click({ timeout: 30000 }); await look(`${name}-hint${k + 1}`) }
      if (st.answer.project) { oops('this challenge needs new wiring: not played'); break }
      await type(st.answer.code); await look(`${name}-typed`, false); const r = await verdict(name); if (r !== null) { oops(`${name}: the answer was refused: ${r}`); await look(`${name}-stuck`, false); break }
      await look(`${name}-done`); const next = await page.innerText('.steps .now [data-next]'); await go(); await wait(400); say(`"${next}" opened "${await page.innerText('.left h2').catch(() => 'the lessons page')}"`)
    }
  }
  console.log(`  played in ${Math.round((Date.now() - t0) / 1000)} s`); await page.close()
}

for (const id of wanted.length ? wanted : all.map(l => l.id)) { const l = all.find(x => x.id === id); if (!l) oops(`no lesson "${id}"`); else await play(l).catch(e => oops(`${id} stopped: ${String(e.stack).slice(0, 500)}`)) }
await browser.close(); console.log(bad ? `\n${bad} problems` : '\nNo problems'); process.exit(bad ? 1 : 0)
