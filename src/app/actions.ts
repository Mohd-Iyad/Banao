// Run, Stop and Restart. Everything that starts the circuit goes through here.
import { effect, signal, untracked } from '@preact/signals'
import { type BoardType, type EspBoard, isEsp } from '../compiler/boards'
import { compile, preloadCompiler } from '../compiler/client'
import { forChip, runsOnChip } from '../compiler/realChip'
import type { AnyChip, CodeProblem, Program } from '../compiler/types'
import { librariesOf, usedBy } from '../libraries/library'
import { boardIds, codeOf } from '../model/code'
import type { Project } from '../model/types'
import { typeOf } from '../parts/boards'
import { anyPython, langOf, speaksPython } from '../python/files'
import { forPython } from '../python/firmware'
import { readTrace } from '../python/trace'
import { sim } from '../sim/client'
import type { Speed } from '../sim/protocol'
import { codeBridge } from './bridge'
import { chipMb, chipNote, onChip } from './chip'
import { making, presenter } from './making'
import { board, compiler, faults, forgetText, frame, problems, project, redo, run, serialText, showBoard, speed, undo } from './store'

/** What is running now, or ran last. `n` goes up with every start. */
export const started = signal<{ n: number; project: Project; program: Program } | null>(null)
/** Why the last Run did not start, when it is not a mistake in the code */
export const runNote = signal<string | null>(null)
let ticket = 0
const ROOMY = ((navigator as { deviceMemory?: number }).deviceMemory ?? 4) >= 8 && (navigator.hardwareConcurrency ?? 2) >= 4

const HERE = 'Your code runs on the stand-in chip now.'
/** The program for the simulated ESP32 or ESP8266. Null: the stand-in chip runs it, and `chipNote` says why. */
async function onRealChip(code: string, board: EspBoard, wanted: () => boolean): Promise<{ app: NonNullable<Program['app']>; chip: AnyChip } | { problems: CodeProblem[] } | null> {
  const it = `The simulated ${board === 'esp32' ? 'ESP32' : 'ESP8266'}`, say = (why: string) => { if (wanted()) chipNote.value = `${why} ${HERE}`; return null }
  const libs = await librariesOf(project.value); if (!runsOnChip(code, libs)) return say(`${it} only knows the memory card library SD.h.`)
  const r = await forChip(code, board, n => { if (wanted()) chipMb.value = n / 1e6 }, wanted, libs)
  if ('without' in r) return say(`${it} does not have ${r.without}.`)
  if ('failed' in r) return say(r.failed === 'memory' ? `${it} needs more free memory. Close other tabs and programs.` : `${it} did not arrive. Check the internet, then click Run again.`)
  return r
}

/** The stand-in chip knows only a part of what a real board can do. With these mistakes the real compiler has the last word. A missing ; or a word that is nearly right needs no second look. */
const LIMIT = /^not in Banao|No such file or directory|^missing library|was not declared|has not been declared|does not name a type|has no member|is not a member|no matching function|section exceeds/
/** Something that Banao's own compiler does not have. The other mistakes may only be echoes of it. */
const ABSENT = /^not in Banao|No such file or directory|^missing library/, PLAIN = /^(fatal )?error: (stray|missing|unterminated)|^no pin |^not for /
const absent = (all: CodeProblem[]) => all.some(p => ABSENT.test(p.raw) && !p.fix && !p.help.startsWith('Did you mean')) && !all.some(p => p.ours || PLAIN.test(p.raw))
export const maybeReal = (all: CodeProblem[]) => absent(all) || all.some(p => LIMIT.test(p.raw.replace(/^(fatal )?error: /, ''))) && all.every(p => !p.ours && !p.fix && !p.help.startsWith('Did you mean') && (LIMIT.test(p.raw.replace(/^(fatal )?error: /, '')) || !/^(fatal )?error: (expected|stray|missing|extraneous|unterminated)|^no pin |^not for /.test(p.raw)))

const kinds = (p: Project) => boardIds(p).map(id => `${id} ${typeOf(p, id)}`).join()
export async function startRun() {
  const mine = ++ticket, p = project.value, was = kinds(p), ids = boardIds(p), made: Made[] = [], show = presenter(() => mine === ticket)
  if (run.value === 'running') sim.stop()
  run.value = 'compiling'; problems.value = []; faults.value = []; forgetText(); frame.value = null; runNote.value = null; chipNote.value = null
  if (compiler.value.phase === 'failed') preloadCompiler()
  // Python runs from line to line inside MicroPython, so there are no lines to stop at
  if (speed.value === 'line' && anyPython(p)) speed.value = 1
  for (const id of ids.length ? ids : [undefined]) { const m = await build(mine, show, codeOf(p, id), typeOf(p, id), id); if (!m) return; made.push(m) }
  show.step('start'); await show.shown()
  if (mine !== ticket) return
  // The wiring may change meanwhile, but another board needs another program
  if (kinds(project.value) !== was) return startRun()
  const [{ program, chip }, ...rest] = made, others = Object.fromEntries(rest.map((m, i) => [ids[i + 1], { program: m.program, chip: m.chip }]))
  making.value = null; problems.value = made[Math.max(0, ids.indexOf(board.value ?? ''))].warnings
  started.value = { n: (started.value?.n ?? 0) + 1, project: project.value, program }
  sim.speed(speed.value); if (rest.length) sim.run(project.value, program, chip, others); else sim.run(project.value, program, chip); run.value = 'running'
}
interface Made { program: Program; chip?: AnyChip; warnings: CodeProblem[] }
/** The program of one board. Null: something is wrong with it, and that is on screen now, or another Run has begun. */
async function build(mine: number, show: ReturnType<typeof presenter>, text: string, board: BoardType, id?: string): Promise<Made | null> {
  if (langOf(project.value, id) === 'python') return buildPython(mine, show, text, board, id)
  const simulated = isEsp(board) && onChip.value
  // A computer with room builds the real program at the same time as Banao's own compiler looks for mistakes
  if (simulated && ROOMY) void librariesOf(project.value).then(libs => mine === ticket && runsOnChip(text, libs) ? forChip(text, board, undefined, () => mine === ticket, libs) : null).catch(() => {})
  let result: Awaited<ReturnType<typeof compile>> | null = null
  try { result = await compile(text, board, show.step, usedBy(text, await librariesOf(project.value))) } catch { /* said below */ }
  await show.shown()
  if (mine !== ticket) return null
  const onReal = async () => { chipMb.value = 0; show.step('chip'); const r = isEsp(board) ? await onRealChip(text, board, () => mine === ticket) : null; await show.shown(); return r }
  let real: Awaited<ReturnType<typeof onRealChip>> = null
  if (result && !result.ok && simulated && maybeReal(result.problems)) {
    real = await onReal(); if (mine !== ticket) return null
    if (real) result = 'app' in real ? { ok: true, program: { bytes: new Uint8Array(), lines: [], flashUsed: real.app.bytes.length, ramUsed: 0 } } : { ok: false, problems: real.problems }
    else chipNote.value = null
  }
  if (!result || !result.ok) {
    if (id) showBoard(id)
    const ours = result?.problems.find(q => q.ours); run.value = 'stopped'; problems.value = ours ? [] : result?.problems ?? []
    if (problems.value.length) show.wrong(problems.value)
    else runNote.value = compiler.value.phase === 'failed' ? 'The compiler could not be downloaded. Check the internet, then click Run again.' : ours ? `${ours.title} ${ours.help}` : 'The code could not be prepared. Click Run to try again.'
    if (runNote.value) making.value = null
    return null
  }
  if (simulated && !real) { real = await onReal(); if (mine !== ticket) return null }
  if (real && 'problems' in real) { if (id) showBoard(id); run.value = 'stopped'; problems.value = real.problems; show.wrong(real.problems); return null }
  return { program: real ? { ...result.program, app: real.app } : result.program, chip: real?.chip, warnings: result.warnings ?? [] }
}
/** MicroPython reads the code by itself on the board, so nothing is built. A mistake shows when the program gets there. */
async function buildPython(mine: number, show: ReturnType<typeof presenter>, text: string, board: BoardType, id?: string): Promise<Made | null> {
  const stop = (why: string) => { if (id) showBoard(id); run.value = 'stopped'; making.value = null; runNote.value = why; return null }
  if (!speaksPython(board)) return stop('Python runs only on an ESP32 here. Change to C++ above the code.')
  chipMb.value = 0; show.step('python'); const r = await forPython(text, n => { if (mine === ticket) chipMb.value = n / 1e6 }); await show.shown()
  if (mine !== ticket) return null
  return 'failed' in r ? stop('MicroPython did not arrive. Check the internet, then click Run again.') : { ...r, warnings: [] }
}
/** When a program in Python stops with a mistake, it says so on the Serial monitor. The code box shows it at its line. */
export const watchPython = () => effect(() => {
  if (run.value !== 'running') return; const text = serialText.value
  untracked(() => { if (langOf(project.value, board.value) !== 'python') return; const p = readTrace(text, codeOf(project.value, board.value)), old = problems.value[0]; if (p ? old?.raw !== p.raw : old) problems.value = p ? [p] : [] })
})
export function stopRun() {
  ticket++; making.value = null; if (run.value === 'stopped') return
  if (run.value === 'running') sim.stop()
  run.value = 'stopped'
}
export function restart() {
  if (run.value !== 'running') return void startRun()
  forgetText(); sim.restart()
}
export const toggleRun = () => run.value === 'stopped' ? void startRun() : stopRun()
export const setSpeed = (s: Speed) => { speed.value = s; sim.speed(s) }
/** Undo and redo can change the wiring, so the circuit stops first */
export const stepBack = () => { stopRun(); undo() }
export const stepForward = () => { stopRun(); redo() }

const CHANGED = 'Code changed: click Run'
/** Changing the code stops the circuit: what runs is always what is written. The code box takes away only the messages of the changed lines. */
export function watchCode() {
  // The code of every board: looking at another one is not a change
  const all = () => { const p = project.value, ids = boardIds(p); return ids.length ? ids.map(id => codeOf(p, id)).join('\0') : codeOf(p) }
  let last = untracked(all)
  return effect(() => { const now = all(); if (now === last) return; last = now; const told = run.peek() !== 'stopped' || runNote.peek() === CHANGED; if (run.peek() !== 'stopped') stopRun(); making.value = null; if (!codeBridge.peek() && problems.peek().length) problems.value = []; runNote.value = told ? CHANGED : null })
}
