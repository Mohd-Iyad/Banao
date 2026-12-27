// Checks a teacher's own task: the student's circuit has to do what the teacher's finished one does. How it is built does not matter.
import type { BoardType } from '../compiler/boards'
import type { Program } from '../compiler/types'
import { type Gap, difference, gaps, inStep, type Phase, type Recording, script } from '../extras/behaviour'
import type { Tools } from '../extras/hideFault'
import { boardIds } from '../model/code'
import type { Part, Project } from '../model/types'
import { PARTS } from '../parts'
import { boardOf, boardType, isBoard } from '../parts/boards'
import { anyPython } from '../python/files'
import type { Judged } from './engine'
import type { Goal } from './types'

export interface Study { phases: Phase[]; base: Recording[]; text: boolean; /** The parts that count */ parts: Set<string> }
export type Studied = { ok: true; study: Study } | { ok: false; why: string }

const NO = {
  two: 'Banao can only check circuits with one board. This one has two.',
  python: 'Banao can only check programs in C++. This circuit has one in Python.',
  start: 'Banao can only check programs in C++. The circuit that students get has one in Python.',
  code: 'The code of the finished circuit has a mistake, so it cannot run. Open it on the workbench, repair it, then choose it again.',
  web: 'This circuit waits for a web page or for messages, and Banao cannot check that yet.',
  typed: 'This circuit waits for typed text, and Banao cannot check that yet.',
  still: 'Nothing can be seen or heard in this circuit, even when its buttons and sensors are used. Banao has nothing to check.',
  harm: 'Something in the finished circuit is not right yet:',
}
const textOf = (p: Project) => p.code[0]?.text ?? ''

/** Leaves only what counts: the parts of the finished circuit, and the printed text if the teacher wants that. The light on the board counts when there is nothing else. */
function only(r: Recording, parts: Set<string>, text: boolean): Recording {
  const counts = (name: string) => parts.has(name.split('.')[0])
  return { ...r, rows: r.rows.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => counts(k)))), stats: Object.fromEntries(Object.entries(r.stats).filter(([k]) => { const name = k.split(' ')[1]; return name === 'text' ? text : counts(name) })) }
}

/** What the finished circuit does. Says why not if it cannot be checked. */
export async function studyGoal({ project: p, text }: Goal, t: Tools): Promise<Studied> {
  const no = (why: string): Studied => ({ ok: false, why }), code = textOf(p), board = !!boardOf(p)
  if (boardIds(p).length > 1) return no(NO.two)
  if (anyPython(p)) return no(NO.python)
  if (/\b(PubSubClient|HTTPClient|WiFiServer|AsyncWebServer|(ESP8266)?WebServer)\s+\w+/.test(code)) return no(NO.web)
  const program = board ? await t.compile(code, boardType(p)) : null; if (board && !program) return no(NO.code)
  const phases = script(p), one = await t.record(p, program, phases, 1)
  if (one.danger || one.troubles.length) return no(`${NO.harm} ${one.troubles[0] ?? 'a part gets damaged.'}`)
  // What moves or shines on other parts. The board's own light may differ when the student uses another pin.
  const shown = new Set(Object.keys(one.stats).map(k => k.split(' ')[1].split('.')[0]).filter(id => p.parts.some(x => x.id === id))), other = [...shown].filter(id => !isBoard(p.parts.find(x => x.id === id)!.type)), parts = new Set(other.length ? other : shown)
  // "alive" also counts printed text
  const sees = Object.entries(one.stats).some(([k, s]) => parts.has(k.split(' ')[1].split('.')[0]) && (/ (ever|rises)$/.test(k) && s.value > 0)) || other.some(id => ['mean', 'high', 'low'].some(w => { const v = phases.map((_, i) => one.stats[`${i} ${id} ${w}`]?.value ?? one.stats[`${i} ${id}.x ${w}`]?.value ?? 0); return Math.max(...v) - Math.min(...v) > 10 }) || phases.some((_, i) => ['', '.x', '.y'].some(x => (one.stats[`${i} ${id}${x} high`]?.value ?? 0) - (one.stats[`${i} ${id}${x} low`]?.value ?? 0) > 10)))
  const words = Object.entries(one.stats).some(([k, s]) => k.endsWith(' text count') && s.value > 0)
  if (!sees && !words) return no(/Serial\s*\.\s*(available|read)/.test(code) ? NO.typed : NO.still)
  const says = !!text && words || !sees, base = [one, await t.record(p, program, phases, 2)]
  // A program that uses chance: more runs show how much it can differ by itself
  if (difference([one], base[1]) > 0.3) for (const s of [3, 4, 5]) base.push(await t.record(p, program, phases, s))
  return { ok: true, study: { phases, base: base.map(r => only(r, parts, says)), text: says, parts } }
}

const same = (a: Part, b: Part) => JSON.stringify(a.props ?? {}) === JSON.stringify(b.props ?? {})
/** Which part of the student stands for which part of the finished circuit: the same one, else one of the same kind that is alike, else any of that kind */
export function pair(goal: Project, mine: Project): { ids: Map<string, string>; missing: Part[] } {
  const ids = new Map<string, string>(), used = new Set<string>()
  for (const fits of [(a: Part, b: Part) => a.id === b.id, same, () => true]) for (const g of goal.parts) {
    if (ids.has(g.id)) continue
    const m = mine.parts.find(x => x.type === g.type && !used.has(x.id) && fits(g, x)); if (m) { ids.set(g.id, m.id); used.add(m.id) }
  }
  return { ids, missing: goal.parts.filter(g => !ids.has(g.id)) }
}
/** The student's recording, with the names of the finished circuit */
function renamed(r: Recording, ids: Map<string, string>): Recording {
  const back = new Map([...ids].map(([g, m]) => [m, g])), name = (s: string) => { const [id, ...rest] = s.split('.'); return [back.get(id) ?? `?${id}`, ...rest].join('.') }
  return { ...r, rows: r.rows.map(x => Object.fromEntries(Object.entries(x).map(([k, v]) => [name(k), v]))), stats: Object.fromEntries(Object.entries(r.stats).map(([k, v]) => { const [i, n, ...rest] = k.split(' '); return [[i, n === 'text' ? n : name(n), ...rest].join(' '), v] })) }
}

/** "the red LED" */
function called(p: Project, id: string): string {
  const part = p.parts.find(x => x.id === id); if (!part) return 'a part'
  const def = PARTS[part.type], colour = part.props?.color, low = def.name.replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase()), alike = p.parts.filter(x => x.type === part.type)
  return alike.length > 1 && typeof colour === 'string' && /^[a-z]+$/i.test(colour) && alike.filter(x => x.props?.color === colour).length === 1 ? `the ${colour.toLowerCase()} ${low}` : alike.length > 1 ? `one ${low}` : `the ${low}`
}
/** "When you press the push button" */
function when(p: Project, phases: Phase[], i: number): string {
  const set = Object.entries(phases[i]?.set ?? {}); if (!i || !set.length) return 'At the start'
  if (set.length > 1) return set[0][1] ? 'When you press all buttons together' : 'After you let go of all buttons'
  const [name, v] = set[0], k = name.indexOf('.'), id = name.slice(0, k), part = p.parts.find(x => x.id === id), c = PARTS[part?.type ?? '']?.controls.find(x => x.id === name.slice(k + 1)), it = called(p, id), many = (PARTS[part?.type ?? '']?.controls.length ?? 0) > 1, which = many && c ? `**${c.name}** on ${it}` : it
  if (c?.kind === 'press') return v ? `When you press ${which}` : `After you let go of ${which}`
  if (c?.kind === 'switch') return `When ${which} is on **${v ? c.on : c.off}**`
  return c?.kind === 'slider' ? `When ${which} is at ${Math.round(+v * 100) / 100}${c.unit ? ` ${c.unit}` : ''}` : 'Later'
}
/** What a person would notice, never how to repair it */
function tell(p: Project, s: Study, g: Gap): string {
  const [i, name, ...rest] = g.key.split(' '), start = when(p, s.phases, +i), what = rest.at(-1)
  if (name === 'text') { const line = /text "(.*)" (share|number)/.exec(g.key)?.[1]; return !line ? `${start}, the Serial monitor should show ${g.more ? 'fewer' : 'more'} lines.` : g.more && what === 'share' ? `${start}, the Serial monitor says something that your teacher did not ask for: "${line}".` : what === 'share' ? `${start}, the Serial monitor should say something like "${line}". The # stands for a number.` : `${start}, the numbers in the Serial monitor are not right yet.` }
  const id = name.split('.')[0], it = called(p, id), type = p.parts.find(x => x.id === id)?.type ?? '', sound = type === 'buzzer' || type === 'speaker', turns = ['mean', 'low', 'high'].includes(what!), screen = /\.(text|dots|said|bars)$/.test(name)
  if (turns) return `${start}, ${it} should stand or move in another way.`
  if (type === 'motor' || type === 'relay') return `${start}, ${it} should ${what === 'level' ? `turn ${g.more ? 'slower' : 'faster'}` : what === 'rises' ? `switch ${g.more ? 'less' : 'more'} often` : g.more ? 'be on for a shorter time, or not at all' : 'be on for longer'}.`
  if (what === 'level') return `${start}, ${it} should ${screen ? `show ${g.more ? 'less' : 'more'}` : sound ? `sound ${g.more ? 'lower' : 'higher'}` : name.includes('.') ? 'have another colour or brightness' : `be ${g.more ? 'darker' : 'brighter'}`}.`
  if (what === 'rises') return `${start}, ${it} should go on and off ${g.more ? 'less' : 'more'} often.`
  if (what === 'ever') return `${start}, ${it} should ${g.more ? sound ? 'be quiet' : screen ? 'show nothing' : 'stay dark' : sound ? 'make a sound' : screen ? 'show something' : 'light up'}.`
  return `${start}, ${it} should be on for a ${g.more ? 'shorter' : 'longer'} time.`
}

/** Tries the student's circuit out like the finished one */
export async function judge(goal: Goal, s: Study, mine: Project, program: Program | null, t: Pick<Tools, 'record'>): Promise<Judged> {
  const { ids, missing } = pair(goal.project, mine), need = missing.find(x => s.parts.has(x.id) || (PARTS[x.type]?.controls.length ?? 0) > 0), chance = s.base.length > 2
  if (need) { const n = goal.project.parts.filter(x => x.type === need.type).length; return { ok: false, message: `Your circuit still needs ${n > 1 ? `${n} parts of this kind` : 'this part'}: ${PARTS[need.type]?.name ?? need.type}.` } }
  const phases = s.phases.map(f => ({ ...f, set: Object.fromEntries(Object.entries(f.set).map(([k, v]) => { const d = k.indexOf('.'); return [ids.get(k.slice(0, d))! + k.slice(d), v] })) }))
  let best: { by: number; message: string } | null = null
  for (const seed of chance ? [1, 2, 3] : [1]) {
    const raw = await t.record(mine, program, phases, seed); if (raw.danger) return { ok: false, message: `Something goes wrong in your circuit. ${raw.troubles[0] ?? ''} Look at **Problems** for help.`.replace('  ', ' ') }
    const r = only(renamed(raw, ids), s.parts, s.text), all = gaps(s.base, r), by = Math.max(0, ...all.map(g => g.by))
    if (by <= 1 && (!s.base.every(b => inStep(s.base[0], b)) || inStep(s.base[0], r))) return { ok: true }
    // The first moment that is wrong is the easiest to understand. "Stays dark" says more than "on for a longer time".
    const rank = (g: Gap) => +g.key.split(' ')[0] * 10 + ['ever', 'rises', 'on', 'level', 'share'].indexOf(g.key.split(' ').at(-1)!), worst = all.filter(g => g.by > 1).sort((a, b) => rank(a) - rank(b))[0]
    if (!best || by < best.by) best = { by, message: worst ? tell(goal.project, s, worst) : 'The right things happen, but in another order or rhythm.' }
  }
  return { ok: false, message: `Not yet. ${best!.message}` }
}

/** For the teacher, before the class: can it be checked, and is there something left to do? */
export async function readyToCheck(goal: Goal, start: Project, t: Tools): Promise<Studied> {
  const r = await studyGoal(goal, t); if (!r.ok) return r
  if (anyPython(start)) return { ok: false, why: NO.start }
  const board = boardType(start) as BoardType, program = boardOf(start) ? await t.compile(textOf(start), board) : null; if (boardOf(start) && !program || boardIds(start).length > 1) return r
  return (await judge(goal, r.study, start, program, t)).ok ? { ok: false, why: 'The circuit that students get already does the same as the finished one, so there would be nothing left to do.' } : r
}
