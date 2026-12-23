// The real proof: every answer is compiled by the real compiler and run in the real simulation.
import { existsSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'
import { programKey } from '../../src/compiler/key'
import { type ReadyFile, unpack } from '../../src/compiler/ready'
import type { Program } from '../../src/compiler/types'
import { LESSONS } from '../../src/lessons/data'
import { test } from '../../src/lessons/expect'
import type { Check, Expect } from '../../src/lessons/types'
import { createWatch } from '../../src/lessons/watch'
import type { Project } from '../../src/model/types'
import { boardType } from '../../src/parts/boards'
import { check } from '../../src/sim/check'
import { HZ, createWorld } from '../../src/sim/world'
import { nodeCompile } from '../../tools/precompile'
import { built, codeOf, expects, stages, withCode } from './walk'
import { RIGHT, WRONG } from './wrong'

const done = new Map<string, Promise<Program>>()
/** Lesson programs may be compiled already (tools/precompile.ts) */
const ready = (code: string) => { const f = fileURLToPath(new URL(`../../public/programs/${programKey(code)}.json`, import.meta.url)); return existsSync(f) ? Promise.resolve(unpack(JSON.parse(readFileSync(f, 'utf8')) as ReadyFile)) : null }
const compile = (project: Project) => {
  const code = codeOf(project), board = boardType(project), key = board + code
  const p = done.get(key) ?? (board === 'uno' ? ready(code) : null) ?? nodeCompile(code, board).then(r => { if (!r.ok) throw new Error(`${r.problems.map(x => `${x.title} ${x.raw}`).join('\n')}\n${code}`); return r.program })
  done.set(key, p); return p
}
const run = async (project: Project, checks: Check) => { const r = check(project, await compile(project), checks); return r.ok ? 'pass' : r.message }
const change = (code: string, t: { code?: string; swaps?: [string, string][] }) => t.code ?? t.swaps!.reduce((c, [a, b]) => { if (!c.includes(a)) throw new Error(`not in the code: ${a}`); return c.replaceAll(a, b) }, code)

/** Faults seen in the first 8 seconds of the hidden check */
async function faultsIn(project: Project, checks: Check) {
  let budget = 8
  const w = createWorld(project, await compile(project), { seed: 7 }), seen = new Set<string>()
  const look = () => { for (const f of w.faults()) seen.add(`${f.kind} ${f.at.part ?? ''}: ${f.symptom} ${f.explain}`) }
  for (const s of checks) {
    if ('set' in s) for (const [name, v] of Object.entries(s.set)) { const i = name.indexOf('.'); w.control(name.slice(0, i), name.slice(i + 1), v) }
    if ('restart' in s) w.reset()
    if ('send' in s) w.serial(s.send + '\n')
    if ('wait' in s) for (let left = s.wait; left > 0 && budget > 0; left -= 0.5, budget -= 0.5) { w.run(w.cycle + Math.round(Math.min(left, 0.5) * HZ)); w.frame(); look() }
  }
  return [...seen]
}

/** What a student does with the controls to reach a goal, when the goal itself does not say it */
const HANDS: Record<string, (t: number) => Record<string, number | boolean>> = {
  'push-button run': t => ({ 'btn1.down': t % 1 > 0.5 }), 'push-button measure': t => ({ 'btn1.down': t > 0.5 }), 'two-things run': t => ({ 'btn1.down': t % 1 > 0.5 }),
  'light-hunt run': t => ({ 'btn1.down': t % 1 > 0.5, 'btn2.down': t % 1 < 0.5 }),
  'motor-speed measure': t => ({ 'pot1.turn': Math.min(1, t / 8) }), 'turn-a-knob measure': t => ({ 'pot1.turn': Math.min(1, t / 8) }), 'screen measure': t => ({ 'pot1.turn': Math.min(1, t / 12) }), 'esp32 measure': t => ({ 'pot1.turn': Math.min(1, t / 8) }),
  'motion-alarm measure': t => ({ 'pir1.move': t < 2 }), 'wifi measure': t => ({ 'btn1.down': t > 4 && t < 5 }),
  'interrupts measure': t => ({ 'btn1.down': t > 1 }), 'interrupts run': t => ({ 'btn1.down': t > 1 && t < 1.2 }), 'remember run': t => ({ 'pot1.turn': 0.7, 'btn1.down': t > 1 && t < 1.2 }),
}
/** Letters the student sends, one every second */
const SENDS: Record<string, string> = { 'talk run': 'rg', 'talk measure': 'U' }
/** When the student clicks Restart */
const AGAIN: Record<string, number> = { 'remember run': 2 }
/** Seconds until a Run or Measure step is done, or null after 12 seconds. Before Run there is no program and nobody has touched a control. */
async function reach(project: Project, until: Expect, name: string, running = true) {
  const w = createWorld(project, running ? await compile(project) : null, { seed: 7 }), watch = createWatch(); let said = ''
  const move = (c: Record<string, number | boolean>) => { for (const [n, v] of Object.entries(c)) { const i = n.indexOf('.'); if (w.controlOf(n) !== v) w.control(n.slice(0, i), n.slice(i + 1), v) } }
  if (running) for (const e of expects(until)) if ('control' in e) move({ [e.control]: 'is' in e ? e.is as boolean : e.above === undefined ? e.below! * 0.7 : e.below === undefined ? e.above * 1.05 : (e.above + e.below) / 2 })
  const look = { state: watch.state, volts: (r: string) => watch.volts(w.nets.of(r)), control: (n: string) => w.controlOf(n), get said() { return said }, blinks: watch.blinks, joined: w.nets.joined }
  let again = AGAIN[name] ?? Infinity, sent = 0; const letters = running ? SENDS[name] ?? '' : ''
  for (; w.t < (running ? 12 : 1); ) {
    if (sent < letters.length && w.t > sent + 0.5) w.serial(letters[sent++] + '\n')
    if (running && w.t > again) { again = Infinity; w.reset(); said = '' }
    if (running && HANDS[name]) move(HANDS[name](w.t)); w.run(w.cycle + 0.02 * HZ); const f = w.frame(); watch.add(f); said += f.serial; if (test(until, look)) return w.t }
  return null
}

export function prove(ids: string[]) {
  for (const l of LESSONS.filter(x => ids.includes(x.id))) describe(l.id, () => {
    const all = stages(l), last = all.at(-1)!
    for (const s of l.steps) if (s.kind === 'run' || s.kind === 'measure') it(`the ${s.kind} step can be finished`, async () => { 
      expect(await reach(built(l), s.until, `${l.id} ${s.kind}`)).not.toBeNull()
      expect(await reach(built(l), s.until, `${l.id} ${s.kind}`, false), 'already done before Run').toBeNull()
    })
    for (const s of all) {
      it(`${s.name}: the start does not pass, the answer does`, async () => {
        const before = await run(s.project, s.checks); expect(before).not.toBe('pass'); expect(before).not.toMatch(/cannot work out|too long/)
        expect(await run(s.answer, s.checks)).toBe('pass')
      })
      it(`${s.name}: the answer has no faults`, async () => { expect(await faultsIn(s.answer, s.checks)).toEqual([]) })
    }
    it('the start circuit runs without faults', async () => { expect(await faultsIn(withCode(all[0].name.endsWith('fix') ? all[0].answer : last.project, codeOf(l.start)), [{ wait: 3 }])).toEqual([]) })
    for (const t of WRONG[l.id]) it(`wrong: ${t.why}`, async () => { expect(await run(withCode(last.answer, change(codeOf(last.answer), t)), last.checks)).toMatch(new RegExp(t.says)) })
    for (const t of RIGHT[l.id] ?? []) it(`right: ${t.why}`, async () => { expect(await run(withCode(last.answer, change(codeOf(last.answer), t)), last.checks)).toBe('pass') })
  })
}
