import { beforeEach, describe, expect, it } from 'vitest'
import { answer, cleanPlan, endOf, MOST_STUDENTS, type Reply, type World } from '../../server/classes'
import { memory } from '../../server/memory'

const HOUR = 3_600_000, DAY = 24 * HOUR, plan = { title: 'Robotics day', ids: ['first-light', 'push-button'], when: '', where: 'Room 2' }
let now = 0, good = ['p1', 'p2'], w: World
beforeEach(() => { now = Date.parse('2027-01-01T08:00:00Z'); good = ['p1', 'p2']; w = { now: () => now, db: memory(() => now), check: async c => ({ print: c, answer: good.includes(c) ? 'yes' : 'no' }), still: p => good.includes(p) } })
const ask = (q: Record<string, unknown>, from = 'a'): Promise<Reply> => answer(q, from, w)
const enter = async (code = 'p1') => (await ask({ do: 'enter', code })).body.token as string
const create = async (token: string) => (await ask({ do: 'create', token, plan })).body.id as string
const join = async (id: string, name = 'Asha') => (await ask({ do: 'join', id, name })).body.me as string
const students = async (token: string, id: string) => (await ask({ do: 'watch', token, id })).body.students as Record<string, unknown>[]

describe('the organiser', () => {
  it('needs a right code, for every single thing', async () => {
    expect((await ask({ do: 'enter', code: 'wrong' })).status).toBe(403)
    for (const what of ['classes', 'create', 'watch', 'change', 'remove', 'end', 'give', 'hold', 'paper', 'mypaper', 'sheet']) for (const token of [undefined, 'A'.repeat(32), 7, { a: 1 }]) expect((await ask({ do: what, token, plan, id: 'AAAAAA' })).status, what).toBe(401)
  })
  it('is let out after ten hours, and at once when the code is stopped', async () => {
    const t = await enter(), id = await create(t); now += 10 * HOUR - 1000; expect((await ask({ do: 'watch', token: t, id })).status).toBe(200); now += 2000; expect((await ask({ do: 'watch', token: t, id })).status).toBe(401)
    const u = await enter(); good = []; expect((await ask({ do: 'watch', token: u, id })).status).toBe(401)
  })
  it('cannot try codes for ever, but can again after ten minutes', async () => {
    for (let i = 0; i < 20; i++) await ask({ do: 'enter', code: 'x' }); expect((await ask({ do: 'enter', code: 'p1' })).status).toBe(429)
    expect((await ask({ do: 'enter', code: 'p1' }, 'somewhere else')).status).toBe(200); now += 11 * 60_000; expect((await ask({ do: 'enter', code: 'p1' })).status).toBe(200)
  })
  it('sees only their own classes', async () => {
    const a = await enter('p1'), b = await enter('p2'), id = await create(a); await join(id)
    for (const what of ['watch', 'change', 'remove', 'end', 'give', 'hold', 'paper', 'mypaper', 'sheet']) expect((await ask({ do: what, token: b, id, plan, student: 'A'.repeat(8) })).status, what).toBe(404)
    expect((await ask({ do: 'classes', token: b })).body.classes).toEqual([]); expect(((await ask({ do: 'classes', token: await enter('p1') })).body.classes as { id: string }[]).map(c => c.id)).toEqual([id])
  })
})
describe('a class', () => {
  it('shows where each student is, and who needs help', async () => {
    const t = await enter(), id = await create(t), me = await join(id, '  Asha\u202e  R ')
    await ask({ do: 'beat', id, me, name: 'Asha R', lesson: 'first-light', step: 3, of: 8, stay: 200, done: ['push-button'], help: true })
    const [s] = await students(t, id); expect(s).toMatchObject({ name: 'Asha R', lesson: 'first-light', step: 3, of: 8, stay: 200, done: ['push-button'], help: true, seen: now })
    expect(me, 'the organiser never gets the secret half').toContain('.'); expect(JSON.stringify(s)).not.toContain(me.split('.')[1])
  })
  it('gives students a changed plan by itself, and only when it changed', async () => {
    const t = await enter(), id = await create(t), me = await join(id), beat = (v: number) => ask({ do: 'beat', id, me, name: 'Asha', v })
    expect((await beat(1)).body.plan).toBeUndefined(); await ask({ do: 'change', token: t, id, plan: { ...plan, ids: ['screen'] } }); expect((await beat(1)).body).toMatchObject({ v: 2, plan: { ids: ['screen'] } }); expect((await beat(2)).body.plan).toBeUndefined()
  })
  it('does not let a student write as someone else, or come back after being removed', async () => {
    const t = await enter(), id = await create(t), me = await join(id), [row] = await students(t, id)
    for (const fake of [`${row.id}.`, `${row.id}.0000`, String(row.id), '', '.', null]) expect((await ask({ do: 'beat', id, me: fake, name: 'x' })).status).toBe(403)
    await ask({ do: 'remove', token: t, id, student: row.id }); expect(await students(t, id)).toEqual([]); expect((await ask({ do: 'beat', id, me, name: 'Asha' })).status).toBe(410); expect(await students(t, id)).toEqual([])
  })
  it('has room for a set number of students', async () => {
    const id = await create(await enter()); for (let i = 0; i < MOST_STUDENTS; i++) await join(id, `s${i}`); expect((await ask({ do: 'join', id, name: 'late' })).status).toBe(409)
  })
  it('forgets everybody when it ends', async () => {
    const t = await enter(), id = await create(t), me = await join(id); await ask({ do: 'end', token: t, id })
    expect((await ask({ do: 'look', id })).body, 'only the lessons stay').toEqual({ plan, v: 0, ended: true }); expect((await ask({ do: 'join', id, name: 'late' })).status).toBe(404); expect((await ask({ do: 'beat', id, me, name: 'Asha' })).status).toBe(404); expect((await ask({ do: 'classes', token: t })).body.classes).toEqual([])
    const again = await create(t); await join(again); now += 4 * DAY; expect((await ask({ do: 'look', id: again })).body.ended).toBe(true); expect((await ask({ do: 'classes', token: await enter() })).body.classes).toEqual([])
  })
  it('lives until after the workshop, and not for ever', () => {
    expect(endOf(plan, now)).toBe(now + 3 * DAY); expect(endOf({ ...plan, when: '2027-01-20T10:00' }, now)).toBe(Date.parse('2027-01-23')); expect(endOf({ ...plan, when: '2031-01-01' }, now)).toBe(now + 60 * DAY); expect(endOf({ ...plan, when: '1999-01-01' }, now)).toBe(now + 3 * DAY)
  })
})
describe('certificates', () => {
  const finish = async (name = 'Asha') => { const t = await enter(), id = await create(t), me = await join(id, name); await ask({ do: 'beat', id, me, name, done: plan.ids }); return { t, id, me, s: me.split('.')[0] } }
  const claimsOf = async (t: string, id: string) => (await ask({ do: 'watch', token: t, id })).body.claims as Record<string, Record<string, string>>
  const show = (code: unknown) => ask({ do: 'show', code })
  it('come at once, but only after every lesson', async () => {
    const t = await enter(), id = await create(t), me = await join(id); await ask({ do: 'beat', id, me, name: 'Asha', done: ['first-light'] })
    expect((await ask({ do: 'claim', id, me, name: 'Asha K' })).body.error).toBe('notyet'); expect((await ask({ do: 'give', token: t, id, student: me.split('.')[0] })).body.error).toBe('notyet')
    await ask({ do: 'beat', id, me, name: 'Asha', done: plan.ids }); const { cert } = (await ask({ do: 'claim', id, me, name: 'Asha K', email: 'a@b.in' })).body
    expect((await show(cert)).body).toEqual({ name: 'Asha K', title: 'Robotics day', ids: plan.ids, date: '2027-01-01T08:00:00.000Z' }); expect((await ask({ do: 'beat', id, me, name: 'Asha', done: plan.ids })).body.cert).toBe(cert)
    expect((await ask({ do: 'claim', id, me, name: 'Asha Khan' })).body.cert, 'a better name keeps the link').toBe(cert); expect((await show(cert)).body.name).toBe('Asha Khan')
  })
  it('wait for the organiser if the organiser wants that', async () => {
    const { t, id, me, s } = await finish(); await ask({ do: 'hold', token: t, id, hold: true }); expect((await ask({ do: 'claim', id, me, name: 'Asha', phone: '+91 98765-43210' })).body).toEqual({})
    expect((await claimsOf(t, id))[s]).toEqual({ name: 'Asha', email: '', phone: '+919876543210' }); const c = (await ask({ do: 'give', token: t, id, student: s })).body.claim as { code: string }
    expect((await ask({ do: 'beat', id, me, name: 'Asha', done: plan.ids })).body.cert).toBe(c.code)
  })
  it('take only an address and a number that can work', async () => {
    const { id, me } = await finish(), claim = (more: object) => ask({ do: 'claim', id, me, name: 'Asha', ...more })
    for (const email of ['a@b', 'x', 'a@b.c?bcc=z@z.zz', 'a b@c.de', '<a@b.cd>']) expect((await claim({ email })).body.error, email).toBe('email')
    for (const phone of ['98765 43210', '+0123456789', '12', '+91abc98765']) expect((await claim({ phone })).body.error, phone).toBe('phone')
    expect((await claim({ phone: '0091 98765 43210', email: 'mum@home.org' })).status).toBe(200); expect((await ask({ do: 'claim', id, me: `${me.split('.')[0]}.00`, name: 'x' })).status).toBe(403)
  })
  it('never show who asked for them, and lose the email and the number with the class', async () => {
    const { t, id, me, s } = await finish(), { cert } = (await ask({ do: 'claim', id, me, name: 'Asha', email: 'a@b.in', phone: '+919876543210' })).body
    expect(JSON.stringify((await show(cert)).body)).not.toMatch(/a@b|98765|from/); expect(JSON.stringify(await students(t, id))).not.toContain('a@b.in'); expect((await claimsOf(t, id))[s].email).toBe('a@b.in')
    await ask({ do: 'end', token: t, id }); expect(await w.db([['HGETALL', `claims:${id}`]])).toEqual([[]]); expect((await show(cert)).status, 'the link lives on').toBe(200)
    now += 61 * DAY; expect((await show(cert)).status).toBe(404); for (const c of ['', 'A'.repeat(16), 5, null]) expect((await show(c)).status).toBe(404)
  })
  it('go with a student who is removed', async () => {
    const { t, id, me, s } = await finish(), { cert } = (await ask({ do: 'claim', id, me, name: 'Rude' })).body; await ask({ do: 'remove', token: t, id, student: s }); expect((await show(cert)).status).toBe(404); expect((await ask({ do: 'claim', id, me, name: 'Rude' })).status).toBe(410)
  })
  it('can have a picture of the organiser, and only a picture', async () => {
    const { t, id, me } = await finish(), src = 'data:image/jpeg;base64,/9j/4AAQ', paper = (more: object) => ask({ do: 'paper', token: t, id, ...more }), { cert } = (await ask({ do: 'claim', id, me, name: 'Asha' })).body
    for (const bad of ['', 'https://x.y/z.png', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', 'data:image/png;base64,"><script>', `data:image/png;base64,${'A'.repeat(500_000)}`]) expect((await paper({ src: bad })).status).toBe(400)
    expect((await paper({ place: {} })).status, 'nothing to move yet').toBe(400); await paper({ src, place: { x: 40, y: 200, size: 6, color: 'red' } }); expect((await show(cert)).body.paper).toEqual({ src, x: 40, y: 95, size: 6, color: '#141A2C' })
    await paper({ place: { x: 20, y: 30, size: 4, color: '#FFFFFF' } }); expect((await show(cert)).body.paper).toEqual({ src, x: 20, y: 30, size: 4, color: '#FFFFFF' }); expect((await ask({ do: 'mypaper', token: t, id })).body.paper).toMatchObject({ src })
    await paper({ none: true }); expect((await show(cert)).body.paper).toBeUndefined()
  })
  it('keeps the picture after the class only when a certificate shows it', async () => {
    const src = 'data:image/jpeg;base64,/9j/4AAQ', kept = async (id: string) => (await w.db([['GET', `paper:${id}`]]))[0] !== null
    const a = await finish(); await ask({ do: 'paper', token: a.t, id: a.id, src }); await ask({ do: 'end', token: a.t, id: a.id }); expect(await kept(a.id)).toBe(false)
    const b = await finish(); await ask({ do: 'paper', token: b.t, id: b.id, src }); await ask({ do: 'claim', id: b.id, me: b.me, name: 'Asha' }); await ask({ do: 'end', token: b.t, id: b.id }); expect(await kept(b.id)).toBe(true)
  })
})
describe('a certificate made for one student', () => {
  const src = 'data:image/jpeg;base64,/9j/4AAQ', show = async (code: unknown) => (await ask({ do: 'show', code })).body, kept = async (id: string, s: string) => (await w.db([['GET', `sheet:${id}:${s}`]]))[0] !== null
  it('goes to that student only, also when it takes the place of the usual one', async () => {
    const t = await enter(), id = await create(t), a = await join(id, 'Asha'), b = await join(id, 'Ravi'); for (const me of [a, b]) await ask({ do: 'beat', id, me, name: 'x', done: plan.ids })
    const { cert } = (await ask({ do: 'claim', id, me: a, name: 'Asha', email: 'a@b.in' })).body, other = (await ask({ do: 'claim', id, me: b, name: 'Ravi' })).body.cert
    const c = (await ask({ do: 'sheet', token: t, id, student: a.split('.')[0], src })).body.claim; expect(c).toEqual({ name: 'Asha', email: 'a@b.in', phone: '', code: cert, sheet: true })
    expect((await show(cert)).sheet).toBe(src); expect((await show(other)).sheet).toBeUndefined(); expect(JSON.stringify(await show(cert))).not.toContain(a.split('.')[0])
    await ask({ do: 'sheet', token: t, id, student: a.split('.')[0], none: true }); expect((await show(cert)).sheet).toBeUndefined(); expect(await kept(id, a.split('.')[0])).toBe(false)
  })
  it('waits until the student has finished, even when the organiser gives all others by hand', async () => {
    const t = await enter(), id = await create(t), me = await join(id), s = me.split('.')[0]; await ask({ do: 'hold', token: t, id, hold: true })
    expect(((await ask({ do: 'sheet', token: t, id, student: s, src })).body.claim as { code?: string }).code).toBeUndefined(); expect((await ask({ do: 'claim', id, me, name: 'Asha' })).body.error).toBe('notyet')
    await ask({ do: 'beat', id, me, name: 'Asha', done: plan.ids }); const { cert } = (await ask({ do: 'claim', id, me, name: 'Asha K' })).body; expect(await show(cert)).toMatchObject({ name: 'Asha K', sheet: src })
  })
  it('stays for 60 days after the class if it was given, and goes with the class if not', async () => {
    const t = await enter(), id = await create(t), a = await join(id, 'Asha'), b = await join(id, 'Ravi'), [x, y] = [a, b].map(m => m.split('.')[0]); await ask({ do: 'beat', id, me: a, name: 'Asha', done: plan.ids })
    const c = (await ask({ do: 'sheet', token: t, id, student: x, src })).body.claim as { code: string }; await ask({ do: 'sheet', token: t, id, student: y, src }); await ask({ do: 'end', token: t, id })
    expect(await kept(id, y)).toBe(false); now += 59 * DAY; expect((await show(c.code)).sheet).toBe(src); now += 2 * DAY; expect((await show(c.code)).error).toBe('nocert'); expect(await kept(id, x)).toBe(false)
  })
  it('is only a small picture, for a student of the class', async () => {
    const t = await enter(), id = await create(t), s = (await join(id)).split('.')[0]
    for (const bad of ['', 'data:text/html;base64,AAAA', 'data:image/svg+xml;base64,AAAA', `data:image/png;base64,${'A'.repeat(230_000)}`]) expect((await ask({ do: 'sheet', token: t, id, student: s, src: bad })).status).toBe(400)
    expect((await ask({ do: 'sheet', token: t, id, student: 'A'.repeat(8), src })).status).toBe(404)
    await ask({ do: 'sheet', token: t, id, student: s, src }); await ask({ do: 'remove', token: t, id, student: s }); expect(await kept(id, s)).toBe(false)
  })
})
describe('a class without certificates', () => {
  it('gives none, until the organiser turns them on', async () => {
    const t = await enter(), id = (await ask({ do: 'create', token: t, plan: { ...plan, plain: true } })).body.id as string, me = await join(id); await ask({ do: 'beat', id, me, name: 'Asha', done: plan.ids })
    expect((await ask({ do: 'look', id })).body.plan).toEqual({ ...plan, plain: true }); expect((await ask({ do: 'claim', id, me, name: 'Asha' })).body.error).toBe('plain')
    await ask({ do: 'change', token: t, id, plan }); expect((await ask({ do: 'beat', id, me, name: 'Asha', v: 1, done: plan.ids })).body.plan).toEqual(plan); expect((await ask({ do: 'claim', id, me, name: 'Asha' })).body.cert).toBeTruthy()
  })
})
describe('nonsense', () => {
  it('is turned down, or cleaned', async () => {
    for (const q of [null, 7, 'x', [], {}, { do: 'constructor' }]) expect((await answer(q, 'a', w)).status).toBeGreaterThanOrEqual(400)
    expect(cleanPlan({ ids: ['../../x', '<b>', 5] })).toBeNull(); expect(cleanPlan({ ids: ['ok', 'ok', 'NO'], title: 'a'.repeat(500), when: 'tomorrow' })).toEqual({ ids: ['ok'], title: 'a'.repeat(80), when: '', where: '' })
    const t = await enter(), id = await create(t), me = await join(id); await ask({ do: 'beat', id, me, name: 'A', step: 1e99, of: -3, stay: NaN, done: 'x', lesson: '<img>' }); expect((await students(t, id))[0]).toMatchObject({ step: 99, of: 0, stay: 0, done: [], lesson: null })
    expect((await ask({ do: 'join', id, name: ' \n ' })).status).toBe(400)
  })
})
