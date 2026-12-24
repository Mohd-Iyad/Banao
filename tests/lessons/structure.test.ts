import { describe, expect, test } from 'vitest'
import { findLines } from '../../src/code/text'
import { LESSONS } from '../../src/lessons/data'
import { begin, secret } from '../../src/lessons/engine'
import { measured } from '../../src/lessons/expect'
import type { Check, Expect } from '../../src/lessons/types'
import { legsAt, refPos } from '../../src/model/geometry'
import { buildNets } from '../../src/model/nets'
import { partOf, type Project } from '../../src/model/types'
import { PARTS } from '../../src/parts'
import { built, codeOf, expects, pointed, refsIn, stages, step, texts } from './walk'

const lessons = LESSONS.filter(l => l.kind === 'lesson'), challenges = LESSONS.filter(l => l.kind === 'challenge')
const KINDS = ['predict', 'build', 'run', 'measure', 'read', 'fix', 'change', 'challenge']

test('25 lessons and five challenges, in order', () => {
  expect(lessons.map(l => l.n)).toEqual(Array.from({ length: 25 }, (_, i) => i + 1))
  expect(challenges.map(l => l.n)).toEqual([1, 2, 3, 4, 5])
  expect(new Set(LESSONS.map(l => l.id)).size).toBe(LESSONS.length)
})

test('a lesson that asks for a voltage also shows it', () => {
  for (const l of LESSONS) for (const s of l.steps) if (s.kind === 'measure' && s.also && 'el' in s.also && s.also.el === 'volts') expect('ref' in s.point.at || measured(s.until), l.id).toBeTruthy()
})

const circuits = (p: Project) => {
  const bad: string[] = [], used = new Map<string, string>(), ids = new Set<string>()
  const take = (hole: string, by: string) => { if (used.has(hole)) bad.push(`${hole} is used by ${used.get(hole)} and ${by}`); used.set(hole, by) }
  for (const x of [...p.parts, ...p.wires]) { if (ids.has(x.id)) bad.push(`two things are called ${x.id}`); ids.add(x.id) }
  for (const part of p.parts) {
    const def = PARTS[part.type]; if (!def) { bad.push(`no part type ${part.type}`); continue }
    for (const [k, v] of Object.entries(part.props ?? {})) {
      const prop = def.props.find(q => q.id === k)
      if (!prop) bad.push(`${part.id} has no setting ${k}`)
      else if (prop.kind === 'choice' && !prop.choices.some(c => c.value === v)) bad.push(`${part.id} ${k} cannot be ${v}`)
    }
    if (def.mount === 'base') { if (!part.at || part.leads) bad.push(`${part.id} must stand on the table`); continue }
    const leads = part.leads ?? {}
    if (Object.keys(leads).sort().join() !== def.pins.map(q => q.id).sort().join()) bad.push(`${part.id} has loose legs`)
    for (const h of Object.values(leads)) { if (!refPos(p, PARTS, h)) bad.push(`${part.id} is in ${h}, which does not exist`); take(h, part.id) }
    if (def.mount === 'legs') {
      const land = legsAt(p, PARTS, part.type, refPos(p, PARTS, leads[def.pins[0].id])!, part.rot ?? 0)
      if (JSON.stringify(Object.entries(land ?? {}).sort()) !== JSON.stringify(Object.entries(leads).sort())) bad.push(`${part.id} legs land in ${JSON.stringify(land)}`)
    }
  }
  for (const w of p.wires) for (const end of [w.from, w.to]) { if (!refPos(p, PARTS, end)) bad.push(`${w.id} ends at ${end}, which does not exist`); take(end, w.id) }
  return bad
}
const known = (p: Project, checks: Check | Expect[]) => {
  const bad: string[] = []
  const control = (name: string) => { const [id, c] = name.split('.'), d = PARTS[partOf(p, id)?.type ?? '']; if (!d?.controls.some(x => x.id === c)) bad.push(`no control ${name}`) }
  const look = (e: Expect) => { for (const x of expects(e)) {
    if ('part' in x) { if (!PARTS[partOf(p, x.part)?.type ?? '']?.stateKeys.includes(x.key)) bad.push(`no state ${x.part}.${x.key}`) }
    else if ('ref' in x) { if (!refPos(p, PARTS, x.ref)) bad.push(`no pin ${x.ref}`) }
    else if ('joined' in x) { for (const r of x.joined) if (!refPos(p, PARTS, r)) bad.push(`no pin ${r}`) }
    else if ('control' in x) control(x.control)
    else if ('blinks' in x) { if (!partOf(p, x.blinks)) bad.push(`no part ${x.blinks}`) }
    else if ('running' in x) bad.push('running: only for circuits of a teacher')
    else expect(() => new RegExp(x.said, 'm')).not.toThrow()
  } }
  for (const c of checks) if ('set' in c) Object.keys(c.set).forEach(control); else if ('expect' in c) look(c.expect); else if (!('wait' in c) && !('restart' in c) && !('send' in c)) look(c)
  return bad
}

describe.each(LESSONS.map(l => [l.id, l] as const))('%s', (_, l) => {
  test('has the right steps in the right order', () => {
    const kinds = l.steps.map(s => s.kind)
    if (l.kind === 'lesson') expect(kinds).toEqual(KINDS)
    else { expect(kinds.at(-1)).toBe('challenge'); expect(kinds).toEqual(KINDS.filter(k => kinds.includes(k as never))) }
    for (const t of l.shows) expect(PARTS[t], t).toBeTruthy()
  })

  test('text is there, short and plain', () => {
    const bad: string[] = []
    for (const [where, t] of texts(l)) {
      if (!t.trim()) bad.push(`${where} is empty`)
      if (/[—–;…]|[\u{1F300}-\u{1FAFF}]|\b(obviously|simply|just|easy|easily|wrong with you|utilize|leverage)\b/iu.test(t.replace(/`[^`]*`/g, ''))) bad.push(`${where}: ${t}`)
      if ((t.match(/`/g)?.length ?? 0) % 2 || (t.match(/\*\*/g)?.length ?? 0) % 2) bad.push(`${where} has an open mark: ${t}`)
      for (const s of t.replace(/`[^`]*`/g, 'code').split(/(?<=[.!?:])\s+|\n/)) if (s.split(/\s+/).filter(Boolean).length > 25) bad.push(`${where} is too long: ${s}`)
    }
    expect(bad).toEqual([])
  })

  test('circuits are possible on a real breadboard', () => {
    expect(circuits(l.start)).toEqual([])
    expect(circuits(built(l))).toEqual([])
    for (const s of stages(l)) { expect(circuits(s.project), s.name).toEqual([]); expect(circuits(s.answer), s.name).toEqual([]) }
  })

  test('each build task is open before it is done and closed after', () => {
    const b = step(l, 'build'); if (!b) return
    const need = (p: Project) => { const n = buildNets(p, PARTS); return b.tasks.map(t => expects(t.need).every(e => 'joined' in e && n.joined(...e.joined) !== !!e.not)) }
    expect(need(l.start)).toEqual(b.tasks.map(() => false)); expect(need(built(l))).toEqual(b.tasks.map(() => true))
    for (const t of b.tasks) {
      expect(t.to, t.say).toBeTruthy()
      if (t.wire) expect([t.from, t.to!].flatMap(x => refsIn(x.at)), t.say).toEqual(t.wire)
    }
  })

  test('no hidden check keeps the student waiting', () => {
    const long = stages(l).map(s => [s.name, s.checks.reduce((n, c) => n + ('wait' in c ? c.wait : 0), 0)] as const).filter(([, seconds]) => seconds > 15.001)
    expect(long).toEqual([])
  })

  test('everything the page points at is on the page', () => {
    const bad: string[] = []
    for (const { where, target, project } of pointed(l)) {
      for (const r of refsIn(target)) if (!refPos(project, PARTS, r)) bad.push(`${where}: no ${r}`)
      if ('part' in target && !partOf(project, target.part)) bad.push(`${where}: no part ${target.part}`)
      if ('el' in target && target.el.startsWith('control:')) bad.push(...known(project, [{ control: target.el.slice(8) }]).map(b => `${where}: ${b}`))
      if ('wire' in target && !project.wires.some(w => w.id === target.wire)) bad.push(`${where}: no wire ${target.wire}`)
      if ('line' in target) {
        const code = codeOf(project), found = findLines(code, target.line, target.to)
        if (!found) { bad.push(`${where}: no code line "${target.line}"`); continue }
        // Without this, a missing last line would be shown as the first line only
        const last = code.split('\n')[found[1] - 1].replace(/\s/g, '')
        if (target.to && !last.includes(target.to.replace(/\s/g, ''))) bad.push(`${where}: no code line "${target.to}" after "${target.line}"`)
      }
    }
    expect(bad).toEqual([])
    const change = step(l, 'change'); for (const e of change?.edits ?? []) expect(e.point.say).toBeTruthy()
  })

  test('questions have one right answer', () => {
    for (const q of [step(l, 'predict'), step(l, 'read')?.quiz]) if (q) { expect(q.choices[q.answer]).toBeTruthy(); expect(new Set(q.choices).size).toBe(q.choices.length); expect(q.choices.length).toBeGreaterThan(1) }
  })

  test('checks look at things that exist', () => {
    const now = built(l), r = step(l, 'run'), m = step(l, 'measure')
    expect(known(now, [r, m].flatMap(s => s ? [s.until] : []))).toEqual([])
    for (const s of stages(l)) {
      expect(known(s.answer, s.checks), s.name).toEqual([])
      expect(s.checks.some(c => 'expect' in c), s.name).toBe(true)
      expect(s.checks.every(c => !('wait' in c) || (c.wait >= 0.1 && c.wait <= 45)), s.name).toBe(true)
    }
  })

  test('typed examples are part of the answer', () => {
    for (const e of step(l, 'change')?.edits ?? []) if (e.example) {
      const answer = e.answer.split('\n').map(x => x.trim())
      for (const line of e.example.split('\n').map(x => x.trim()).filter(Boolean)) expect(answer, e.say).toContain(line)
    }
  })

  test('code is tidy', () => {
    for (const p of [l.start, ...stages(l).flatMap(s => [s.project, s.answer])]) {
      const t = codeOf(p); expect(t).not.toMatch(/\t|[ \t]+$|\n\n\n/m); expect(t.endsWith('}\n')).toBe(true)
      for (const line of t.split('\n')) expect(line.match(/^ */)![0].length % 2, line).toBe(0)
      for (const line of t.split('\n')) expect(line.length, line).toBeLessThanOrEqual(72)
    }
  })
})

test('a broken circuit differs from the good one, and the answer is different from the start', () => {
  for (const l of LESSONS) for (const s of stages(l)) expect(JSON.stringify([s.project.parts, s.project.wires, codeOf(s.project)]), s.name).not.toBe(JSON.stringify([s.answer.parts, s.answer.wires, codeOf(s.answer)]))
})

test('a fault nobody has told about stays a secret until it is repaired', () => {
  const l = LESSONS.find(x => x.id === 'fridge-alarm')!, fix = l.steps.findIndex(s => s.kind === 'fix')
  const at = { ...begin(l), step: fix, hints: 2 }, done = at.passed.slice(); done[fix] = true
  expect(secret(l, begin(l))).toBe(true); expect(secret(l, at)).toBe(true); expect(secret(l, { ...at, passed: done })).toBe(false); expect(secret(l, { ...at, step: fix + 1 })).toBe(false)
  expect(LESSONS.filter(x => x.id !== 'fridge-alarm' && x.id !== 'car-gate').some(x => secret(x, begin(x)))).toBe(false)
})
