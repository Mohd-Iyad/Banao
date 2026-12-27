// The rules of live classes. It knows nothing about the web or the database: both are handed in, so the tests can use a small stand-in.
// Kept as little as possible: a first name or nickname, the lesson, the step and the ticks. Everything goes when the class ends.
// Only a certificate stays for 60 days, so that its link works: the name on it, the workshop, the lessons and the date.
// The list of lessons stays as long, without anybody's name, so that the link of a class still leads to its lessons.
import type { Answer } from '../src/organise/codes'
import { cleanOwn, type OwnCircuit } from '../src/share/own'

export interface LivePlan { title: string; ids: string[]; when: string; where: string; /** Without certificates, for an ordinary lesson at school */ plain?: true; /** Circuits of the teacher. Their ids stand in `ids`. The files are kept beside the class, because the class itself is read all the time. */ own?: OwnCircuit[] }
/** What a student's page sends. `stay` is how many seconds they have been on this step. */
export interface Beat { name: string; lesson: string | null; step: number; of: number; stay: number; done: string[]; help: boolean }
export interface Student extends Beat { id: string; seen: number }
/** What a student asks for at the end. The email and the number are for the organiser only, and go when the class ends. */
export interface Claim { name: string; email: string; phone: string; /** The certificate, once it is given */ code?: string; /** The organiser made a whole certificate for this student */ sheet?: boolean }
/** The organiser's own picture, and where the name goes on it: `x` and `y` are the middle of the name, `size` its height, all in hundredths of the width or height */
export interface Place { x: number; y: number; size: number; color: string }
export interface Paper extends Place { src: string }
export interface Given { name: string; title: string; ids: string[]; date: string; paper?: Paper; /** A whole certificate: the name is already on the picture */ sheet?: string; /** The teacher's own circuits, by name */ own?: { id: string; title: string; shows: string[] }[] }
interface Klass { print: string; secret: string; plan: LivePlan; v: number; ends: number; out: string[]; /** Certificates wait for the organiser */ hold?: boolean; /** Has an own picture */ own?: boolean }
export type Command = (string | number)[]
/** Runs commands of Redis, all in one trip, and gives back one result for each */
export type Db = (commands: Command[]) => Promise<unknown[]>
export interface World { db: Db; now: () => number; /** Says whether an organiser code is right */ check: (code: string) => Promise<{ print: string; answer: Answer }>; /** Is that code still good? */ still: (print: string) => boolean }
export interface Reply { status: number; body: Record<string, unknown> }

export const KEEP_DAYS = 60, COLORS = ['#141A2C', '#2A4BA0', '#FFFFFF'], MOST_PICTURE = 400_000, /** A whole class has one each, so these are smaller */ MOST_SHEET = 220_000
export const HOURS = 10, MOST_STUDENTS = 120, MOST_CLASSES = 20
const DAY = 86_400_000, LETTERS = '23456789ABCDEFGHJKMNPQRSTWXYZ'
const yes = (body: Record<string, unknown> = {}): Reply => ({ status: 200, body })
const no = (status: number, error: string): Reply => ({ status, body: { error } })

const random = (n: number) => { let s = ''; while (s.length < n) for (const b of crypto.getRandomValues(new Uint8Array(n * 2))) if (b < 232 && s.length < n) s += LETTERS[b % 29]; return s }
async function seal(text: string, secret: string) { const h = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret} ${text}`)); return [...new Uint8Array(h)].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join('') }

const words = (x: unknown, most: number) => typeof x === 'string' ? x.replace(/[\p{Cc}\p{Cf}]/gu, '').replace(/\s+/g, ' ').trim().slice(0, most) : ''
const count = (x: unknown, most: number) => typeof x === 'number' && Number.isFinite(x) ? Math.max(0, Math.min(most, Math.round(x))) : 0
const ids = (x: unknown) => Array.isArray(x) ? [...new Set(x.filter((i): i is string => typeof i === 'string' && /^[a-z0-9-]{1,40}$/.test(i)))].slice(0, 60) : []
const email = (x: unknown) => { const t = words(x, 100); return /^[^\s@<>"',;:?&]{1,64}@[^\s@<>"',;:?&]+\.[^\s@<>"',;:?&]{2,}$/.test(t) ? t : '' }
/** WhatsApp needs the whole number with the country code */
export const phone = (x: unknown) => { const t = words(x, 40).replace(/[\s().-]/g, '').replace(/^00/, '+'); return /^\+[1-9]\d{7,14}$/.test(t) ? t : '' }
const part = (x: unknown, least: number, most: number, other: number) => typeof x === 'number' && Number.isFinite(x) ? Math.round(Math.max(least, Math.min(most, x)) * 10) / 10 : other
const cleanPlace = (x: unknown): Place => { const p = (x ?? {}) as Record<string, unknown>; return { x: part(p.x, 5, 95, 50), y: part(p.y, 5, 95, 50), size: part(p.size, 2, 12, 5), color: COLORS.find(c => c === p.color) ?? COLORS[0] } }
const picture = (x: unknown, most = MOST_PICTURE) => typeof x === 'string' && x.length <= most && /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/.test(x) ? x : ''
export function cleanPlan(x: unknown): LivePlan | null {
  const p = (x ?? {}) as Record<string, unknown>, asked = ids(p.ids), own = cleanOwn(p.own, asked), chosen = asked.filter(i => !i.startsWith('own-') || own.some(c => c.id === i)); if (!chosen.length) return null
  return { title: words(p.title, 80), ids: chosen, when: typeof p.when === 'string' && /^(\d{4}-\d\d-\d\d)?(T\d\d:\d\d)?$/.test(p.when) ? p.when : '', where: words(p.where, 80), ...(p.plain === true && { plain: true as const }), ...(own.length && { own }) }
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

  const filesKey = (id: string) => `files:${id}`
  /** The plan with the files of the teacher's circuits, for whoever is going to open them */
  const whole = async (id: string, p: LivePlan): Promise<LivePlan> => {
    if (!p.own) return p
    const [t] = await w.db([['GET', filesKey(id)]]), files = typeof t === 'string' ? JSON.parse(t) as Record<string, string> : {}
    return { ...p, own: p.own.map(c => ({ ...c, file: files[c.id], ...(c.check && files[`${c.id}!`] && { answer: files[`${c.id}!`] }) })) }
  }
  /** Takes the files out of a new plan. A circuit that the class had before may come without its file. Null if one is missing. */
  const unpack = async (id: string | null, p: LivePlan): Promise<{ plan: LivePlan; files: Record<string, string> } | null> => {
    if (!p.own) return { plan: p, files: {} }
    const [t] = id && p.own.some(c => !c.file || c.check && !c.answer) ? await w.db([['GET', filesKey(id)]]) : [], old = typeof t === 'string' ? JSON.parse(t) as Record<string, string> : {}, files: Record<string, string> = {}
    for (const c of p.own) { const f = c.file ?? old[c.id]; if (!f) return null; files[c.id] = f; if (c.check) { const a = c.answer ?? old[`${c.id}!`]; if (!a) return null; files[`${c.id}!`] = a } }
    return { plan: { ...p, own: p.own.map(({ file: _, answer: __, ...c }) => c) }, files }
  }
  const keep = (id: string, k: Klass, files: Record<string, string>): Command => Object.keys(files).length ? ['SET', filesKey(id), JSON.stringify(files), 'EX', seconds(k) + KEEP_DAYS * 86_400] : ['DEL', filesKey(id)]
  const after = (id: string, k: Klass): Command => ['SET', `after:${id}`, JSON.stringify(k.plan), 'EX', seconds(k) + KEEP_DAYS * 86_400]
  const sheet = (id: string, student: string) => `sheet:${id}:${student}`
  const claims = (id: string) => `claims:${id}`, finished = (s: { done: string[] }, k: Klass) => k.plan.ids.every(i => s.done.includes(i))
  /** Makes the certificate, or writes a new name on the one that was given before. The link stays the same. */
  const give = async (id: string, k: Klass, student: string, c: Claim): Promise<Claim> => {
    const made = { ...c, code: c.code ?? random(16) }, g = { name: c.name, title: k.plan.title, ids: k.plan.ids, date: new Date(now).toISOString(), from: id, ...(k.plan.own && { own: k.plan.own.map(({ id, title, shows }) => ({ id, title, shows })) }), ...(c.sheet && { student }) }
    await w.db([...(c.sheet ? [['EXPIRE', sheet(id, student), KEEP_DAYS * 86_400]] : []), ['SET', `given:${made.code}`, JSON.stringify(g), 'EX', KEEP_DAYS * 86_400], ['HSET', claims(id), student, JSON.stringify(made)], ['EXPIRE', claims(id), seconds(k)], ['EXPIRE', `paper:${id}`, KEEP_DAYS * 86_400]])
    return made
  }

  if (q.do === 'enter') {
    if (await often('enter', 20)) return no(429, 'wait')
    const { print, answer } = await w.check(typeof q.code === 'string' ? q.code.slice(0, 40) : ''); if (answer !== 'yes') return no(403, answer)
    const token = random(32); await w.db([['SET', `open:${token}`, print, 'EX', HOURS * 3600]]); return yes({ token, ends: now + HOURS * 3_600_000 })
  }

  // ---- Whoever has the link of a certificate
  if (q.do === 'show') {
    if (await often('show', 400)) return no(429, 'wait')
    const code = typeof q.code === 'string' && /^[A-Z0-9]{16}$/.test(q.code) ? q.code : ''; if (!code) return no(404, 'nocert')
    const [t] = await w.db([['GET', `given:${code}`]]); if (typeof t !== 'string') return no(404, 'nocert')
    const { from, student, ...g } = JSON.parse(t) as Given & { from: string; student?: string }, [p, whole] = await w.db([['GET', `paper:${from}`], ...(student ? [['GET', sheet(from, student)]] : [])])
    if (typeof whole === 'string') return yes({ ...g, sheet: whole })
    return yes({ ...g, ...(typeof p === 'string' && { paper: JSON.parse(p) }) })
  }

  // ---- Students
  if (q.do === 'look') {
    const c = await load(); if (c) return yes({ plan: await whole(c[0], c[1].plan), v: c[1].v })
    const [t] = typeof q.id === 'string' && /^[A-Z0-9]{6}$/.test(q.id) ? await w.db([['GET', `after:${q.id}`]]) : []
    return typeof t === 'string' ? yes({ plan: await whole(String(q.id), JSON.parse(t) as LivePlan), v: 0, ended: true }) : no(404, 'gone')
  }
  if (q.do === 'claim') {
    if (await often('claim', 400)) return no(429, 'wait')
    const c = await load(); if (!c) return no(404, 'gone')
    const [id, k] = c, [r, s] = (typeof q.me === 'string' ? q.me : '').split('.'); if (!r || s !== await seal(r, k.secret)) return no(403, 'who'); if (k.out.includes(r)) return no(410, 'removed'); if (k.plan.plain) return no(409, 'plain')
    const [t, before] = await w.db([['HGET', `students:${id}`, r], ['HGET', claims(id), r]]); if (typeof t !== 'string' || !finished(JSON.parse(t) as Student, k)) return no(409, 'notyet')
    const name = words(q.name, 40), mail = email(q.email), number = phone(q.phone); if (!name) return no(400, 'name')
    if (words(q.email, 200) && !mail) return no(400, 'email'); if (words(q.phone, 200) && !number) return no(400, 'phone')
    const old = typeof before === 'string' ? JSON.parse(before) as Claim : null, mine: Claim = { name, email: mail, phone: number, ...(old?.code && { code: old.code }), ...(old?.sheet && { sheet: true }) }
    if (!k.hold || mine.code || mine.sheet) return yes({ cert: (await give(id, k, r, mine)).code })
    await w.db([['HSET', claims(id), r, JSON.stringify(mine)], ['EXPIRE', claims(id), seconds(k)]]); return yes()
  }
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
    // The certificate may have been given in the meantime
    const [t] = finished(s, k) ? await w.db([['HGET', claims(id), me.split('.')[0]]]) : [], cert = typeof t === 'string' ? (JSON.parse(t) as Claim).code : undefined
    return yes({ ...(q.do === 'join' && { me }), v: k.v, ...(q.v !== k.v && { plan: await whole(id, k.plan) }), ...(cert && !k.plan.plain && { cert }) })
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
    const clean = cleanPlan(q.plan), got = clean && await unpack(null, clean); if (!clean) return no(400, 'plan'); if (!got) return no(400, 'circuit')
    const plan = got.plan, [n] = await w.db([['HLEN', `mine:${print}`]]); if (Number(n) >= MOST_CLASSES) return no(409, 'many')
    const id = random(6), k: Klass = { print, secret: random(24), plan, v: 1, ends: endOf(plan, now), out: [] }
    const [made] = await w.db([[...save(id, k), 'NX'], after(id, k), ...(plan.own ? [keep(id, k, got.files)] : []), ['HSET', `mine:${print}`, id, now], ['EXPIRE', `mine:${print}`, 70 * 86_400]])
    return made ? yes({ id, plan, v: 1, ends: k.ends }) : no(503, 'again')
  }
  const c = await load(); if (!c || c[1].print !== print) return no(404, 'gone')
  const [id, k] = c
  if (q.do === 'watch') {
    const [flat, asked] = await w.db([['HGETALL', `students:${id}`], ['HGETALL', claims(id)]])
    return yes({ now, plan: k.plan, v: k.v, ends: k.ends, hold: !!k.hold, own: !!k.own, claims: Object.fromEntries(pairs(asked).map(([s, t]) => [s, JSON.parse(t) as Claim])), students: pairs(flat).filter(([s]) => !k.out.includes(s)).map(([s, t]) => ({ id: s, ...JSON.parse(t) as Omit<Student, 'id'> })) })
  }
  if (q.do === 'change') {
    const clean = cleanPlan(q.plan), got = clean && await unpack(id, clean); if (!clean) return no(400, 'plan'); if (!got) return no(400, 'circuit')
    const plan = got.plan; k.plan = plan; k.v++; k.ends = Math.max(k.ends, endOf(plan, now)); await w.db([save(id, k), after(id, k), keep(id, k, got.files), ['EXPIRE', `students:${id}`, seconds(k)], ['EXPIRE', claims(id), seconds(k)]]); return yes({ plan, v: k.v, ends: k.ends })
  }
  if (q.do === 'remove') {
    const s = typeof q.student === 'string' && /^[A-Z0-9]{8}$/.test(q.student) ? q.student : ''; if (!s) return no(400, 'who')
    const [t] = await w.db([['HGET', claims(id), s]]), code = typeof t === 'string' ? (JSON.parse(t) as Claim).code : undefined
    k.out = [...k.out, s].slice(-500); await w.db([save(id, k), ['HDEL', `students:${id}`, s], ['HDEL', claims(id), s], ['DEL', sheet(id, s)], ...(code ? [['DEL', `given:${code}`]] : [])]); return yes()
  }
  if (q.do === 'give') {
    const s = typeof q.student === 'string' && /^[A-Z0-9]{8}$/.test(q.student) ? q.student : ''; if (!s) return no(400, 'who')
    const [t, before] = await w.db([['HGET', `students:${id}`, s], ['HGET', claims(id), s]]); if (typeof t !== 'string') return no(404, 'who')
    const student = JSON.parse(t) as Student; if (!finished(student, k)) return no(409, 'notyet')
    return yes({ claim: await give(id, k, s, typeof before === 'string' ? JSON.parse(before) as Claim : { name: student.name, email: '', phone: '' }) })
  }
  if (q.do === 'sheet') {
    // A certificate that the organiser made for one student. Whoever has not finished gets it when they do.
    const s = typeof q.student === 'string' && /^[A-Z0-9]{8}$/.test(q.student) ? q.student : ''; if (!s) return no(400, 'who')
    const [t, before] = await w.db([['HGET', `students:${id}`, s], ['HGET', claims(id), s]]); if (typeof t !== 'string') return no(404, 'who')
    const student = JSON.parse(t) as Student, old = typeof before === 'string' ? JSON.parse(before) as Claim : { name: student.name, email: '', phone: '' }
    if (q.none === true) { const { sheet: _, ...c } = old; await w.db([['DEL', sheet(id, s)], ['HSET', claims(id), s, JSON.stringify(c)]]); return yes({ claim: c.code ? await give(id, k, s, c) : c }) }
    const src = picture(q.src, MOST_SHEET); if (!src) return no(400, 'picture')
    const c: Claim = { ...old, sheet: true }
    await w.db([['SET', sheet(id, s), src, 'EX', seconds(k) + KEEP_DAYS * 86_400], ['HSET', claims(id), s, JSON.stringify(c)], ['EXPIRE', claims(id), seconds(k)]])
    return yes({ claim: finished(student, k) ? await give(id, k, s, c) : c })
  }
  if (q.do === 'hold') { k.hold = q.hold === true; await w.db([save(id, k)]); return yes({ hold: k.hold }) }
  if (q.do === 'paper') {
    // Without a picture only the name moves; `none` goes back to the certificate of Banao
    if (q.none === true) { k.own = false; await w.db([save(id, k), ['DEL', `paper:${id}`]]); return yes() }
    const [t] = q.src === undefined ? await w.db([['GET', `paper:${id}`]]) : [], src = typeof t === 'string' ? (JSON.parse(t) as Paper).src : picture(q.src); if (!src) return no(400, 'picture')
    k.own = true; await w.db([save(id, k), ['SET', `paper:${id}`, JSON.stringify({ src, ...cleanPlace(q.place) }), 'EX', seconds(k) + KEEP_DAYS * 86_400]]); return yes()
  }
  if (q.do === 'mypaper') { const [t] = await w.db([['GET', `paper:${id}`]]); return yes({ paper: typeof t === 'string' ? JSON.parse(t) : null }) }
  if (q.do === 'end') {
    // The organiser's picture is by far the largest thing kept: it stays only if there is a certificate that shows it
    const [asked] = await w.db([['HGETALL', claims(id)]]), all = pairs(asked).map(([s, t]) => [s, JSON.parse(t) as Claim] as const), given = all.some(([, c]) => c.code), unused = all.filter(([, c]) => c.sheet && !c.code).map(([s]) => sheet(id, s))
    await w.db([['DEL', `class:${id}`, `students:${id}`, claims(id), ...unused, ...(given ? [] : [`paper:${id}`])], after(id, { ...k, ends: now }), ['EXPIRE', filesKey(id), KEEP_DAYS * 86_400], ['HDEL', `mine:${print}`, id], ...(given ? [['EXPIRE', `paper:${id}`, KEEP_DAYS * 86_400]] : [])]); return yes()
  }
  return no(400, 'what')
}

/** Upstash gives a hash as a flat list: name, value, name, value */
const pairs = (x: unknown): [string, string][] => Array.isArray(x) ? Array.from({ length: x.length >> 1 }, (_, i) => [String(x[2 * i]), String(x[2 * i + 1])] as [string, string]) : []
