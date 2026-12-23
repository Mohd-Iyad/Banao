// Walks through a lesson the way a student does, so tests can look at the circuit and code of every step.
import type { Check, Expect, Lesson, Point, Step, Target } from '../../src/lessons/types'
import type { Project, Ref } from '../../src/model/types'

type Of<K extends Step['kind']> = Extract<Step, { kind: K }>
export const step = <K extends Step['kind']>(l: Lesson, kind: K) => l.steps.find(s => s.kind === kind) as Of<K> | undefined
export const codeOf = (p: Project) => p.code[0].text
export const withCode = (p: Project, text?: string): Project => text === undefined ? p : { ...p, code: [{ ...p.code[0], text }] }

/** The circuit once every build task is done */
export function built(l: Lesson): Project {
  const tasks = step(l, 'build')?.tasks ?? []
  return { ...l.start, wires: [...l.start.wires, ...tasks.flatMap((t, i) => t.wire ? [{ id: `built${i}`, from: t.wire[0], to: t.wire[1], color: 'white' as const, bends: [] }] : [])] }
}

export interface Stage { name: string; project: Project; checks: Check; answer: Project; pass: string }
/** Every step that has checks: what the student starts from and the model answer */
export function stages(l: Lesson): Stage[] {
  const out: Stage[] = []; let now = built(l)
  for (const s of l.steps) {
    if (s.kind === 'fix') {
      const good = withCode(s.answer.project ?? now, s.answer.code ?? codeOf(now))
      out.push({ name: `${l.id} fix`, project: withCode(s.broken.project ?? now, s.broken.code ?? codeOf(now)), checks: s.checks, answer: good, pass: s.pass }); if (s.unseen) now = good
    }
    if (s.kind === 'change') for (const [i, e] of s.edits.entries()) {
      out.push({ name: `${l.id} edit ${i + 1}`, project: now, checks: e.checks, answer: withCode(now, e.answer), pass: e.pass }); now = withCode(now, e.answer)
    }
    if (s.kind === 'challenge') out.push({ name: `${l.id} challenge`, project: now, checks: s.checks, answer: withCode(s.answer.project ?? now, s.answer.code), pass: s.pass })
  }
  return out
}

export interface Pointed { where: string; target: Target; project: Project }
/** Everything the page points at, with the circuit and code on screen at that moment */
export function pointed(l: Lesson): Pointed[] {
  const out: Pointed[] = [], done = built(l); let now = l.start
  const add = (where: string, project: Project, ...ps: (Point | undefined)[]) => { for (const p of ps) if (p) out.push({ where, target: p.at, project }) }
  for (const s of l.steps) {
    const at = `${l.id} ${s.kind}`
    if (s.kind === 'predict') add(at, now, ...s.look)
    if (s.kind === 'build') { add(at, now, ...s.tasks.flatMap(t => [t.from, t.to])); now = done }
    if (s.kind === 'run' || s.kind === 'measure') add(at, now, s.point, s.kind === 'measure' && s.also ? { at: s.also, say: '' } : undefined)
    if (s.kind === 'read') { for (const p of s.parts) out.push({ where: at, target: p.at, project: now }); add(at, now, s.quiz.point) }
    if (s.kind === 'fix') add(at, withCode(s.broken.project ?? now, s.broken.code ?? codeOf(now)), ...s.hints.map(h => h.point))
    if (s.kind === 'fix' && s.unseen) now = withCode(s.answer.project ?? now, s.answer.code ?? codeOf(now))
    if (s.kind === 'change') for (const e of s.edits) { add(at, now, e.point); now = withCode(now, e.answer) }
    if (s.kind === 'challenge') add(at, now, ...s.hints.map(h => h.point))
  }
  return out
}

/** Every text a student can read, with where it is */
export function texts(l: Lesson): [where: string, text: string][] {
  const out: [string, string][] = [[`${l.id} title`, l.title], [`${l.id} about`, l.about]]
  const go = (at: string, v: unknown, key = '') => {
    if (typeof v === 'string') { if (TEXT.has(key)) out.push([at, v]) }
    else if (Array.isArray(v)) v.forEach((x, i) => go(`${at}[${i}]`, x, key))
    else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!SKIP.has(k)) go(`${at}.${k}`, x, k)
  }
  l.steps.forEach(s => go(`${l.id} ${s.kind}`, s)); return out
}
const TEXT = new Set(['ask', 'does', 'where', 'choices', 'why', 'say', 'intro', 'then', 'pass', 'label', 'right', 'wrong', 'else'])
const SKIP = new Set(['project', 'answer', 'need', 'until', 'expect', 'set', 'at', 'wire', 'part', 'code'])

export function expects(e: Expect): Exclude<Expect, { all: Expect[] } | { any: Expect[] }>[] {
  return 'all' in e ? e.all.flatMap(expects) : 'any' in e ? e.any.flatMap(expects) : [e]
}
export const refsIn = (t: Target): Ref[] => 'ref' in t ? [t.ref] : 'refs' in t ? t.refs : []
