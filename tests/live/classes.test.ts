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
    for (const what of ['classes', 'create', 'watch', 'change', 'remove', 'end']) for (const token of [undefined, 'A'.repeat(32), 7, { a: 1 }]) expect((await ask({ do: what, token, plan, id: 'AAAAAA' })).status, what).toBe(401)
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
    for (const what of ['watch', 'change', 'remove', 'end']) expect((await ask({ do: what, token: b, id, plan, student: 'A'.repeat(8) })).status, what).toBe(404)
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
    expect((await ask({ do: 'look', id })).status).toBe(404); expect((await ask({ do: 'beat', id, me, name: 'Asha' })).status).toBe(404); expect((await ask({ do: 'classes', token: t })).body.classes).toEqual([])
    const again = await create(t); await join(again); now += 4 * DAY; expect((await ask({ do: 'look', id: again })).status).toBe(404); expect((await ask({ do: 'classes', token: await enter() })).body.classes).toEqual([])
  })
  it('lives until after the workshop, and not for ever', () => {
    expect(endOf(plan, now)).toBe(now + 3 * DAY); expect(endOf({ ...plan, when: '2027-01-20T10:00' }, now)).toBe(Date.parse('2027-01-23')); expect(endOf({ ...plan, when: '2031-01-01' }, now)).toBe(now + 60 * DAY); expect(endOf({ ...plan, when: '1999-01-01' }, now)).toBe(now + 3 * DAY)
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
