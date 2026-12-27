import { beforeEach, describe, expect, it } from 'vitest'
import { answer, type LivePlan, type World } from '../../server/classes'
import { memory } from '../../server/memory'
import { begin, finished, judged, next, pass, say } from '../../src/lessons/engine'
import { finishedCircuit, wrongWire } from '../../src/lessons/build'
import { ownLesson, readyForClass } from '../../src/lessons/own'
import { LESSONS } from '../../src/lessons/data'
import { emptyProject } from '../../src/model/types'
import { buildNets } from '../../src/model/nets'
import { PARTS } from '../../src/parts'
import { toFile } from '../../src/save/file'
import { groupLink, readHash, withOwn } from '../../src/share/link'
import { chosenOnly, cleanOwn, isOwn, MOST_FILE, MOST_OWN, newOwnId, type OwnCircuit, samePlan, signOf } from '../../src/share/own'

const circuit = finishedCircuit(LESSONS.find(l => l.id === 'first-light')!), ready = readyForClass(toFile(circuit)); if (!ready.ok) throw Error(ready.why)
const own = (more: Partial<OwnCircuit> = {}): OwnCircuit => ({ id: 'own-abc123', title: 'Traffic light', say: 'Make it blink faster.', build: true, shows: ready.shows, file: ready.file, ...more })

describe('what a teacher sends', () => {
  it('is cleaned, and has limits', () => {
    expect(isOwn(newOwnId())).toBe(true); expect(cleanOwn([own()], ['own-abc123'])).toEqual([own()]); expect(cleanOwn([own()], ['first-light'])).toEqual([])
    for (const bad of [null, 7, {}, [null], [{ id: 'first-light' }], [{ id: 'own-<b>' }]]) expect(cleanOwn(bad, ['own-<b>', 'first-light'])).toEqual([])
    const [c] = cleanOwn([{ id: 'own-abc123', title: '  A\u202e\nb ', say: 'one\r\n\r\n\r\n\r\ntwo\u0007', build: 'yes', shows: ['led', '<img>', 3], file: 'x'.repeat(MOST_FILE + 1), extra: 1 }], ['own-abc123'])
    expect(c).toEqual({ id: 'own-abc123', title: 'A b', say: 'one\n\ntwo', shows: ['led'] })
    const many = Array.from({ length: 9 }, (_, i) => own({ id: `own-aaaaa${i}` })); expect(cleanOwn(many, many.map(c => c.id))).toHaveLength(MOST_OWN); expect(cleanOwn([own(), own()], ['own-abc123'])).toHaveLength(1)
  })
  it('is refused with a reason when it cannot work', () => {
    for (const text of ['', 'hello', '{"format":"banao"}', toFile(emptyProject())]) { const r = readyForClass(text); expect(r.ok).toBe(false); if (!r.ok) expect(r.why.length).toBeGreaterThan(15) }
    const long = readyForClass(toFile({ ...circuit, code: [{ name: 'sketch.ino', text: '// x\n'.repeat(20_000) }] })); expect(long).toMatchObject({ ok: false, why: expect.stringContaining('too big') })
    const odd = readyForClass(toFile({ ...circuit, parts: [...circuit.parts, { id: 'z', type: 'timemachine', at: [0, 0] }] })); expect(odd).toMatchObject({ ok: false, why: expect.stringContaining('timemachine') })
    expect(readyForClass(toFile({ ...circuit, blocks: 'x'.repeat(100_000) }))).toMatchObject({ ok: true, wires: circuit.wires.length })
  })
  it('goes into a link and comes back the same', async () => {
    const p = { title: 'Class 8', ids: ['first-light', 'own-abc123'], when: '', where: '', own: [own(), own({ id: 'own-zzzzzz' })] }, h = new URL(await groupLink(p, 'https://x.test/')).hash, r = readHash(h, ['first-light'])
    if (r?.kind !== 'plan') throw Error('no plan'); const back = await withOwn(r.plan, r.own); expect(back.own).toEqual([own()]); expect(samePlan(back, p)).toBe(true); expect(samePlan({ ...back, own: [own({ say: 'Else' })] }, p)).toBe(false)
    await expect(withOwn(r.plan, r.own!.slice(0, 40))).rejects.toThrow(); await expect(withOwn(r.plan)).rejects.toThrow()
    expect(chosenOnly(p).own).toHaveLength(1); expect(chosenOnly({ ...p, ids: ['first-light'] }).own).toBeUndefined()
  })
})

describe('a task that Banao checks', () => {
  const checked = own({ check: { v: signOf(ready.file) }, answer: ready.file })
  it('keeps its answer, and only a clean one', () => {
    expect(cleanOwn([checked], ['own-abc123'])).toEqual([checked]); expect(cleanOwn([{ ...checked, check: { v: '<b>', text: 1 } }], ['own-abc123'])).toEqual([own()]); expect(cleanOwn([{ ...checked, say: '' }], ['own-abc123'])[0]).not.toHaveProperty('check'); expect(cleanOwn([{ ...own(), answer: 'x' }], ['own-abc123'])).toEqual([own()])
  })
  it('does not take the word of the student', () => {
    const l = ownLesson(checked)!, last = l.steps.length - 1, s = { ...begin(l), step: last, reached: last }; expect(l.steps[last]).toMatchObject({ kind: 'task', goal: { project: { format: 'banao' } } })
    expect(say(l, s)).toBe(s); expect(judged(l, s, { ok: false, message: 'No' })).toMatchObject({ ok: false, no: 'No' }); expect(judged(l, s, { ok: true }).ok).toBe(true)
    expect(say(l, judged(l, s, { ok: false, message: 'No', unsure: true })).ok).toBe(true)
  })
  it('without its answer the student says it, as before', () => { const l = ownLesson({ ...checked, answer: undefined })!; expect(l.steps.at(-1)).toEqual({ kind: 'task', say: 'Make it blink faster.' }) })
})

describe('the lesson made from a circuit', () => {
  it('asks for every wire, then runs, then gives the task', () => {
    const l = ownLesson(own())!, builds = l.steps.filter(s => s.kind === 'build'), tasks = builds.flatMap(s => s.tasks)
    expect(l.start.wires).toEqual([]); expect(tasks).toHaveLength(circuit.wires.length); expect(l.steps.slice(-2).map(s => s.kind)).toEqual(['run', 'task']); expect(l.start.parts).toHaveLength(circuit.parts.length)
    const done = finishedCircuit(l), n = buildNets(done, PARTS), empty = buildNets(l.start, PARTS); for (const w of circuit.wires) { expect(n.joined(w.from, w.to)).toBe(true); expect(empty.joined(w.from, w.to), `${w.from} ${w.to}`).toBe(false) }
    for (const t of tasks) expect(t.say).toMatch(/^Connect .+ to .+\.$/); expect(tasks.map(t => t.say).join(' ')).toContain('pin 13')
    expect(ownLesson(own())).toBe(l)
  })
  it('leaves the wires in when the students only run it, and ends there without a task', () => {
    const l = ownLesson(own({ build: undefined, say: '' }))!; expect(l.start.wires).toHaveLength(circuit.wires.length); expect(l.steps.map(s => s.kind)).toEqual(['run'])
  })
  it('gets its tick only after every step', () => {
    const l = ownLesson(own())!; let s = begin(l); for (let i = 0; i < l.steps.length - 1; i++) { expect(say(l, s)).toBe(s); s = next(l, pass(l, s)) }
    expect(finished(l, s)).toBe(false); expect(finished(l, say(l, s))).toBe(true)
  })
  it('does not call a wire of an earlier step wrong', () => {
    const l = ownLesson(own())!, all = finishedCircuit(l), more = { ...l, steps: [l.steps[0], ...l.steps] }, st = l.steps[0]; if (st.kind !== 'build') throw Error()
    for (let i = 0; i < st.tasks.length; i++) expect(wrongWire(more, all, st, i)).toBeNull()
  })
  it('is nothing when the file is missing or broken', () => { expect(ownLesson(own({ file: undefined }))).toBeNull(); expect(ownLesson(own({ title: 'x', file: '{' }))).toBeNull() })
})

describe('in a class', () => {
  let now = 0, w: World; const plan = { title: 'Class 8', ids: ['first-light', 'own-abc123'], when: '', where: '', own: [own()] }
  beforeEach(() => { now = Date.parse('2027-01-01T08:00:00Z'); w = { now: () => now, db: memory(() => now), check: async c => ({ print: c, answer: 'yes' }), still: () => true } })
  const ask = (q: Record<string, unknown>) => answer(q, 'a', w), files = (b: Record<string, unknown>) => (b.plan as LivePlan).own?.map(c => c.file)
  it('students get the circuit, the list of the teacher stays light', async () => {
    const token = (await ask({ do: 'enter', code: 'p' })).body.token, made = await ask({ do: 'create', token, plan }), id = made.body.id; expect(made.status).toBe(200); expect(files(made.body)).toEqual([undefined])
    expect(files((await ask({ do: 'look', id })).body)).toEqual([ready.file]); expect(files((await ask({ do: 'watch', token, id })).body)).toEqual([undefined])
    const j = await ask({ do: 'join', id, name: 'Asha', v: 0 }), me = j.body.me; expect(files(j.body)).toEqual([ready.file]); expect((await ask({ do: 'beat', id, me, name: 'Asha', v: 1 })).body.plan).toBeUndefined()
    // A change without the file, as from the tick for certificates
    const light = made.body.plan as LivePlan; expect((await ask({ do: 'change', token, id, plan: { ...light, title: 'New' } })).status).toBe(200); expect(files((await ask({ do: 'beat', id, me, name: 'Asha', v: 1 })).body)).toEqual([ready.file])
    expect((await ask({ do: 'claim', id, me, name: 'Asha' })).body.error).toBe('notyet'); await ask({ do: 'beat', id, me, name: 'Asha', v: 2, done: plan.ids }); const cert = (await ask({ do: 'claim', id, me, name: 'Asha' })).body.cert
    expect((await ask({ do: 'show', code: cert })).body).toMatchObject({ ids: plan.ids, own: [{ id: 'own-abc123', title: 'Traffic light', shows: ready.shows }] })
    await ask({ do: 'end', token, id }); now += 59 * 86_400_000; expect(files((await ask({ do: 'look', id })).body)).toEqual([ready.file]); now += 2 * 86_400_000; expect((await ask({ do: 'look', id })).status).toBe(404)
  })
  it('the finished circuit goes to the students only, and stays when the plan changes', async () => {
    const c = own({ check: { v: 'abc' }, answer: ready.file }), full = { ...plan, own: [c] }, of = (b: Record<string, unknown>) => (b.plan as LivePlan).own?.map(x => [!!x.answer, x.check?.v])
    const token = (await ask({ do: 'enter', code: 'p' })).body.token, made = await ask({ do: 'create', token, plan: full }), id = made.body.id; expect(of(made.body)).toEqual([[false, 'abc']])
    const me = (await ask({ do: 'join', id, name: 'Asha', v: 0 })).body.me; expect(of((await ask({ do: 'look', id })).body)).toEqual([[true, 'abc']])
    await ask({ do: 'change', token, id, plan: { ...made.body.plan as LivePlan, title: 'New' } }); expect(of((await ask({ do: 'beat', id, me, name: 'Asha', v: 1 })).body)).toEqual([[true, 'abc']])
    expect((await ask({ do: 'create', token, plan: { ...plan, own: [{ ...c, answer: undefined }] } })).body.error).toBe('circuit')
  })
  it('says so when a circuit did not arrive, and forgets one that was taken away', async () => {
    const token = (await ask({ do: 'enter', code: 'p' })).body.token; expect((await ask({ do: 'create', token, plan: { ...plan, own: [own({ file: undefined })] } })).body.error).toBe('circuit')
    expect(((await ask({ do: 'create', token, plan: { ...plan, own: undefined } })).body.plan as LivePlan).ids).toEqual(['first-light'])
    const id = (await ask({ do: 'create', token, plan })).body.id; await ask({ do: 'change', token, id, plan: { ...plan, ids: ['first-light'], own: undefined } }); expect(await w.db([['GET', `files:${id}`]])).toEqual([null])
  })
})
