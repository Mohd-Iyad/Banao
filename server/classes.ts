// The rules of live classes. It knows nothing about the web or the database: both are handed in, so the tests can use a small stand-in.
// Kept as little as possible: a first name or nickname, the lesson, the step and the ticks. Everything goes when the class ends.
import type { Answer } from '../src/organise/codes'

export interface LivePlan { title: string; ids: string[]; when: string; where: string }
/** What a student's page sends. `stay` is how many seconds they have been on this step. */
export interface Beat { name: string; lesson: string | null; step: number; of: number; stay: number; done: string[]; help: boolean }
export interface Student extends Beat { id: string; seen: number }
interface Klass { print: string; secret: string; plan: LivePlan; v: number; ends: number; out: string[] }
export type Command = (string | number)[]
/** Runs commands of Redis, all in one trip, and gives back one result for each */
export type Db = (commands: Command[]) => Promise<unknown[]>
export interface World { db: Db; now: () => number; /** Says whether an organiser code is right */ check: (code: string) => Promise<{ print: string; answer: Answer }>; /** Is that code still good? */ still: (print: string) => boolean }
export interface Reply { status: number; body: Record<string, unknown> }

export const HOURS = 10, MOST_STUDENTS = 120, MOST_CLASSES = 20
const DAY = 86_400_000, LETTERS = '23456789ABCDEFGHJKMNPQRSTWXYZ'
const yes = (body: Record<string, unknown> = {}): Reply => ({ status: 200, body })
const no = (status: number, error: string): Reply => ({ status, body: { error } })

const random = (n: number) => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 232 && s.length < n) s += LETTERS[b % 29]; return s }
async function seal(text: string, secret: string) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret} ${text}`)); return [...new Uint8Array(h)].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join('') }

const words = (x: unknown, most: number) => typeof x === 'string' ? x.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, most) : ''
const count = (x: unknown, most: number) => typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(most, Math.round(x))) : 0
const ids = (x: unknown) => Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string' && /^[a-z0-9-]{1,40}$/.test(i)))].slice(0, 60) : []
export function cleanPlan(x: unknown): LivePlan | null {
  const p = (x ?? {}) as Record<string, unknown>, chosen = ids(p.ids); if (!chosen.length) return null
  return { title: words(p.title, 80), ids: chosen, when: typeof p.when === 'string' && /^(\d{4}-\d\d-\d\d)?(T\d\d:\d\d)?$/.test(p.when) ? p.when : '', where: words(p.where, 80) }
}
/** Two days after the workshop, at least three days from now, and never more than sixty */
export function endOf(plan: LivePlan, now: number): number {
  const day = Date.parse(plan.when.slice(0, 10)); return Math.min(now + 60 * DAY, Math.max(now + 3 * DAY, Number.isFinite(day) ? day + 3 * DAY : 0))
}

export async function answer(input: unknown, from: string, w: World): Promise<Reply> {
  const q = (typeof input === 'object' && input ? input : {}) as Record<string, unknown>, now = w.now()
  /** A whole class often shares one address, so the numbers are generous for students */
  const often = async (what: string, most: number) => { const key = `rate:${what}:${from}`, [n] = await w.db([['INCR', key], ['EXPIRE', key, 600, 'NX']]); return Number(n) > most }
  const load = async (): Promise<[string, Klass] | null> => { const id = typeof q.id === 'string' && /^[A-Z0-9]{6}$/.test(q.id) ? q.id : ''; if (!id) return null; const [t] = await w.db([['GET', `class:${id}`]]); return typeof t === 'string' ? [id, JSON.parse(t) as Klass] : null }
  const save = (id: string, k: Klass): Command => ['SET', `class:${id}`, JSON.stringify(k), 'EX', Math.max(60, Math.ceil((k.ends - now) / 1000))]
  const seconds = (k: Klass) => Math.max(60, Math.ceil((k.ends - now) / 1000))

  if (q.do === 'enter') {
    if (await often('enter', 20)) return no(429, 'wait')
    const { print, answer } = await w.check(typeof q.code === 'string' ? q.code.slice(0, 40) : ''); if (answer !== 'yes') return no(403, answer)
    const token = random(32); await w.db([['SET', `open:${token}`, print, 'EX', HOURS * 3600]]); return yes({ token, ends: now + HOURS * 3_600_000 })
  }

  // ---- Students
  if (q.do === 'look') { const c = await load(); return c ? yes({ plan: c[1].plan, v: c[1].v }) : no(404, 'gone') }
  if (q.do === 'join' || q.do === 'beat') {
    if (q.do === 'join' && await often('join', 400)) return no(429, 'wait')
    const c = await load(); if (!c) return no(404, 'gone')
    const [id, k] = c, name = words(q.name, 24); if (!name) return no(400, 'name')
    let me = typeof q.me === 'string' ? q.me : ''
    if (q.do === 'join') {
      const [n] = await w.db([['HLEN', `students:${id}`]]); if (Number(n) >= MOST_STUDENTS) return no(409, 'full')
      const r = random(8); me = `${r}.${await seal(r, k.secret)}`
    } else { const [r, s] = me.split('.'); if (!r || s !== await seal(r, k.secret)) return no(403, 'who'); if (k.out.includes(r)) return no(410, 'removed') }
    const lesson = ids([q.lesson])[0] ?? null
    const s: Omit<Student, 'id'> = { name, lesson, step: count(q.step, 99), of: count(q.of, 99), stay: count(q.stay, 86_400), done: ids(q.done), help: q.help === true, seen: now }
    await w.db([['HSET', `students:${id}`, me.split('.')[0], JSON.stringify(s)], ...(q.do === 'join' ? [['EXPIRE', `students:${id}`, seconds(k)]] : [])])
    return yes({ ...(q.do === 'join' && { me }), v: k.v, ...(q.v !== k.v && { plan: k.plan }) })
  }

  // ---- The organiser
  const token = typeof q.token === 'string' && /^[A-Z0-9]{32}$/.test(q.token) ? q.token : ''
  const [print] = token ? await w.db([['GET', `open:${token}`]]) : [null]
  if (typeof print !== 'string' || !w.still(print)) return no(401, 'closed')
  if (q.do === 'classes') {
    const [flat] = await w.db([['HGETALL', `mine:${print}`]]), found = pairs(flat); if (!found.length) return yes({ classes: [] })
    const rows = await w.db(found.map(([id]) => ['GET', `class:${id}`])), over = found.filter((_, i) => typeof rows[i] !== 'string').map(([id]) => id)
    if (over.length) await w.db([['HDEL', `mine:${print}`, ...over]])
    return yes({ classes: found.flatMap(([id], i) => { const t = rows[i]; if (typeof t !== 'string') return []; const k = JSON.parse(t) as Klass; return [{ id, plan: k.plan, ends: k.ends }] }) })
  }
  if (q.do === 'create') {
    const plan = cleanPlan(q.plan); if (!plan) return no(400, 'plan')
    const [n] = await w.db([['HLEN', `mine:${print}`]]); if (Number(n) >= MOST_CLASSES) return no(409, 'many')
    const id = random(6), k: Klass = { print, secret: random(24), plan, v: 1, ends: endOf(plan, now), out: [] }
    const [made] = await w.db([[...save(id, k), 'NX'], ['HSET', `mine:${print}`, id, now], ['EXPIRE', `mine:${print}`, 70 * 86_400]])
    return made ? yes({ id, plan, v: 1, ends: k.ends }) : no(503, 'again')
  }
  const c = await load(); if (!c || c[1].print !== print) return no(404, 'gone')
  const [id, k] = c
  if (q.do === 'watch') {
    const [flat] = await w.db([['HGETALL', `students:${id}`]])
    return yes({ now, plan: k.plan, v: k.v, ends: k.ends, students: pairs(flat).filter(([s]) => !k.out.includes(s)).map(([s, t]) => ({ id: s, ...JSON.parse(t) as Omit<Student, 'id'> })) })
  }
  if (q.do === 'change') {
    const plan = cleanPlan(q.plan); if (!plan) return no(400, 'plan')
    k.plan = plan; k.v++; k.ends = Math.max(k.ends, endOf(plan, now)); await w.db([save(id, k), ['EXPIRE', `students:${id}`, seconds(k)]]); return yes({ plan, v: k.v, ends: k.ends })
  }
  if (q.do === 'remove') {
    const s = typeof q.student === 'string' && /^[A-Z0-9]{8}$/.test(q.student) ? q.student : ''; if (!s) return no(400, 'who')
    k.out = [...k.out, s].slice(-500); await w.db([save(id, k), ['HDEL', `students:${id}`, s]]); return yes()
  }
  if (q.do === 'end') { await w.db([['DEL', `class:${id}`, `students:${id}`], ['HDEL', `mine:${print}`, id]]); return yes() }
  return no(400, 'what')
}

/** Upstash gives a hash as a flat list: name, value, name, value */
const pairs = (x: unknown): [string, string][] => Array.isArray(x) ? Array.from({ length: x.length >> 1 }, (_, i) => [String(x[2 * i]), String(x[2 * i + 1])] as [string, string]) : []
