import { describe, expect, it } from 'vitest'
import { EXAMPLES } from '../../src/extras/examples'
import { moveWireEnd, remove } from '../../src/editor/ops'
import { judge, pair, readyToCheck, studyGoal } from '../../src/lessons/goal'
import type { Project } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { boardOf, boardType } from '../../src/parts/boards'
import { withLang } from '../../src/python/files'
import { compile, tools } from '../extras/proof'

const get = (id: string) => EXAMPLES.find(e => e.id === id)!.project
const text = (p: Project, ...pairs: [string, string][]): Project => ({ ...p, code: [{ ...p.code[0], text: pairs.reduce((t, [a, b]) => { if (!t.includes(a)) throw new Error(a); return t.replaceAll(a, b) }, p.code[0].text) }] })
const rename = (p: Project, a: string, b: string): Project => JSON.parse(JSON.stringify(p).replaceAll(`"${a}"`, `"${b}"`).replaceAll(`"${a}:`, `"${b}:`)) as Project
const study = async (project: Project, says?: true) => { const goal = { project, ...(says && { text: says }) }, s = await studyGoal(goal, tools); if (!s.ok) throw new Error(s.why); return { goal, study: s.study } }
const ask = async (g: Awaited<ReturnType<typeof study>>, p: Project) => { const r = await judge(g.goal, g.study, p, boardOf(p) ? await compile(p.code[0].text, boardType(p)) : null, tools); return r.ok ? 'right' : r.message }

describe('the same behaviour counts, however it is built', () => {
  it('blink', async () => {
    const p = get('blink'), g = await study(p); expect(await ask(g, p)).toBe('right')
    expect(await ask(g, rename(p, 'led1', 'led7'))).toBe('right')
    expect(await ask(g, text(p, ['delay(500)', 'delay(480)']))).toBe('right')
    expect(await ask(g, text(p, ['delay(500)', 'delay(100)']))).toMatch(/^Not yet\. At the start, the .*LED should go on and off less often\.$/)
    expect(await ask(g, { ...p, wires: [] })).toMatch(/LED should light up\.$/)
    expect(await ask(g, remove(p, PARTS, ['led1']))).toMatch(/still needs this part: .*LED/)
  })
  it('another pin is as good', async () => {
    const p = get('night-light'), g = await study(p), pin = moveWireEnd(p, PARTS, 'w4', 'from', 'uno:10'); if (!pin.ok) throw new Error(pin.why)
    expect(await ask(g, pin.project)).toMatch(/^Not yet/); expect(await ask(g, text(pin.project, ['LAMP = 9', 'LAMP = 10']))).toBe('right')
  })
  it('the order of lights matters', async () => { const p = get('traffic-lights'), g = await study(p); expect(await ask(g, text(p, ['RED = 11', 'RED = 90'], ['GREEN = 9', 'GREEN = 11'], ['RED = 90', 'RED = 9']))).toMatch(/^Not yet/) })
  it('says "red LED" when there are several', async () => { const p = get('traffic-lights'), g = await study(p), red = p.wires.find(w => /:11$/.test(w.from) || /:11$/.test(w.to))!; expect(await ask(g, { ...p, wires: p.wires.filter(w => w !== red) })).toMatch(/red LED should light up/) })
})

describe('printed text', () => {
  const p = get('blink'), says = text(p, ['void setup() {', 'void setup() {\n  Serial.begin(9600);'], ['void loop() {', 'void loop() {\n  Serial.println("Round");'])
  it('counts only when the teacher wants it', async () => {
    expect(await ask(await study(says), p)).toBe('right')
    const g = await study(says, true); expect(await ask(g, says)).toBe('right'); expect(await ask(g, p)).toMatch(/Serial monitor should/); expect(await ask(g, text(says, ['Round', 'Square']))).toMatch(/Serial monitor/)
  })
  it('counts by itself when there is nothing else', async () => { const only = { ...says, parts: says.parts.filter(x => x.type === 'uno'), wires: [] }, g = await study({ ...only, code: [{ ...only.code[0], text: 'void setup() { Serial.begin(9600); }\nvoid loop() { Serial.println("Hello"); delay(500); }' }] }); expect(g.study.text).toBe(true); expect(await ask(g, only)).toMatch(/^Not yet/) })
})

describe('before the class', () => {
  const p = get('blink'), why = async (goal: Project, start: Project) => { const r = await readyToCheck({ project: goal }, start, tools); return r.ok ? 'ready' : r.why }
  it('says what does not work', async () => {
    expect(await why(text(p, ['delay(500)', 'delay(100)']), p)).toBe('ready')
    expect(await why(p, p)).toMatch(/nothing left to do/); expect(await why({ ...p, wires: [] }, p)).toMatch(/nothing to check|not right yet/); expect(await why(text(p, ['delay(500);', 'delay(500)']), p)).toMatch(/mistake/); expect(await why(get('two-boards'), p)).toMatch(/one board/)
  })
  it('refuses Python with the reason, in the answer and in the circuit to start with', async () => {
    const e = get('esp32-blink'), py = withLang(e, 'python'); expect(py.code[0].name).toBe('main.py')
    expect(await why(py, e)).toMatch(/This circuit has one in Python/); expect(await why(e, py)).toMatch(/students get has one in Python/); expect(await why(py, py)).toMatch(/in Python/)
  })
  it('checks the ESP32-S3 and ESP32-C3 by the colour of their light', async () => {
    for (const id of ['s3-colour-wheel', 'c3-warm-light']) { const e = get(id), g = await study(e); expect(await ask(g, e), id).toBe('right'); expect(await ask(g, { ...e, code: [{ ...e.code[0], text: 'void setup() {}\nvoid loop() { delay(100); }' }] }), id).toMatch(/^Not yet/) }
  })
})
it('pairs alike parts first', () => {
  const p = get('traffic-lights'), other = { ...p, parts: p.parts.map(x => x.type === 'led' ? { ...x, id: `my${x.id}` } : x).reverse() }, { ids, missing } = pair(p, other)
  expect(missing).toEqual([]); for (const x of p.parts) if (x.type === 'led') expect(ids.get(x.id)).toBe(`my${x.id}`)
})
