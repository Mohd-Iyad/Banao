// Hides one mistake in a working circuit. A mistake is only used when a hidden copy proves that people can notice it, that nothing burns and that it can be undone.
import { anyPython } from '../python/files'
import { boardIds } from '../model/code'
import type { BoardType } from '../compiler/boards'
import { boardOf, boardType } from '../parts/boards'
import type { Program } from '../compiler/types'
import type { Project } from '../model/types'
import { type Controls, difference, isPlainlyDifferent, isSame, type Phase, type Recording, script } from './behaviour'
import { apply, type Kind, type Level, LEVELS, type Mistake, mistakes } from './mistakes'

export interface Tools {
  /** Null if the code has a mistake */
  compile(code: string, board: BoardType): Promise<Program | null>
  record(p: Project, program: Program | null, phases: Phase[], seed: number): Promise<Recording>
  /** Return true to give up */
  stopped?(): boolean
}
/** What the original does, for judging repairs */
export interface Original { phases: Phase[]; base: Recording[] }
export type Hidden = { ok: true; broken: Project; mistake: Mistake; original: Original; /** What the broken circuit does */ seen: Recording } | { ok: false; why: string }

export const GOAL = 'Something is wrong with this circuit. Can you find it?'
export const SAY = {
  python: 'This game works with code in C++. This circuit has a program in Python.',
  two: 'This game works with one board. This circuit has two.',
  first: 'Get your circuit working first, then hide a fault in it.',
  web: 'This circuit waits for a web page, so there is nothing to compare. Try a circuit that works by itself, or with buttons and sensors.',
  typed: 'This circuit waits for typed text, so there is nothing to compare. Try a circuit that works by itself, or with buttons and sensors.',
  none: 'No good hiding place was found in this circuit. Try another level, or add another part.',
}
const TRIES = 24

/** The same seed gives the same order */
export function random(seed: number) { let a = seed >>> 0; return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296 } }

/** First which group, then which kind, then which one: many wires do not crowd out everything else */
function* inOrder(p: Project, level: Level, seed: number): Generator<Mistake> {
  const roll = random(seed), all = mistakes(p), take = <T>(x: T[]) => Math.floor(roll() * x.length)
  const left = LEVELS[level].map(g => (g as Kind[]).map(k => all.filter(m => m.kind === k)).filter(x => x.length)).filter(g => g.length)
  while (left.length) {
    const g = take(left), k = take(left[g]), [m] = left[g][k].splice(take(left[g][k]), 1)
    if (!left[g][k].length) left[g].splice(k, 1)
    if (!left[g].length) left.splice(g, 1)
    yield m
  }
}

/** Runs the original. The reason if there is nothing to hide a fault in yet. */
export async function studyOriginal(p: Project, controls: Controls, t: Tools): Promise<{ ok: true; original: Original } | { ok: false; why: string }> {
  if (boardIds(p).length > 1) return { ok: false, why: SAY.two }
  if (anyPython(p)) return { ok: false, why: SAY.python }
  if (/\b(HTTPClient|PubSubClient|(ESP8266)?WebServer)\s+\w+/.test(p.code[0]?.text ?? '')) return { ok: false, why: SAY.web }
  const no = { ok: false, why: SAY.first } as const, board = !!boardOf(p), program = board ? await t.compile(p.code[0]?.text ?? '', boardType(p)) : null
  if (!p.parts.length || board && !program) return no
  const phases = script(p, controls), one = await t.record(p, program, phases, 1); if (one.danger || one.troubles.length) return no
  if (!one.alive) return /Serial\.available/.test(p.code[0]?.text ?? '') ? { ok: false, why: SAY.typed } : no
  const base = [one, await t.record(p, program, phases, 2)]
  // A program that uses chance: more runs show how much it can differ by itself
  if (difference([one], base[1]) > 0.3) for (const s of [3, 4, 5]) base.push(await t.record(p, program, phases, s))
  return { ok: true, original: { phases, base } }
}

export async function hide(p: Project, o: { level: Level; seed: number; controls?: Controls; original?: Original }, t: Tools): Promise<Hidden> {
  const study = o.original ? { ok: true as const, original: o.original } : await studyOriginal(p, o.controls ?? {}, t); if (!study.ok) return study
  const { original } = study, chance = original.base.length > 2, board = !!boardOf(p); let tries = 0
  for (const m of inOrder(p, o.level, o.seed)) {
    if (t.stopped?.() || tries++ >= TRIES) break
    const broken = apply(p, m.edits), program = board ? await t.compile(broken.code[0].text, boardType(p)) : null; if (board && !program) continue
    const shows = (r: Recording) => !r.danger && isPlainlyDifferent(original.base, r), one = await t.record(broken, program, original.phases, 1); if (!shows(one)) continue
    // Loose pins read noise: it must show with other noise too
    if ((chance || one.troubles.length) && !shows(await t.record(broken, program, original.phases, 2))) continue
    return { ok: true, mistake: m, original, seen: one, broken: { ...broken, meta: { ...p.meta, title: `${p.meta.title}: find the fault`.slice(0, 120), goal: GOAL } } }
  }
  return { ok: false, why: SAY.none }
}

/** Does it do the same as the original again? How it was repaired does not matter. */
export async function repaired(p: Project, program: Program | null, original: Original, t: Pick<Tools, 'record'>): Promise<boolean> {
  // With chance in the program, one lucky or unlucky run says little
  for (const seed of original.base.length > 2 ? [1, 2, 3] : [1]) if (isSame(original.base, await t.record(p, program, original.phases, seed))) return true
  return false
}
