// Run, Stop and Restart. Everything that starts the circuit goes through here.
import { effect, signal } from '@preact/signals'
import { compile, preloadCompiler } from '../compiler/client'
import type { Program } from '../compiler/types'
import type { Project } from '../model/types'
import { boardType } from '../parts/boards'
import { sim } from '../sim/client'
import type { Speed } from '../sim/protocol'
import { codeBridge } from './bridge'
import { making, presenter } from './making'
import { code, compiler, faults, frame, problems, project, redo, run, serialText, speed, undo } from './store'

/** What is running now, or ran last. `n` goes up with every start. */
export const started = signal<{ n: number; project: Project; program: Program } | null>(null)
/** Why the last Run did not start, when it is not a mistake in the code */
export const runNote = signal<string | null>(null)
let ticket = 0

export async function startRun() {
  const mine = ++ticket, text = code.value, board = boardType(project.value), show = presenter(() => mine === ticket)
  if (run.value === 'running') sim.stop()
  run.value = 'compiling'; problems.value = []; faults.value = []; serialText.value = ''; frame.value = null; runNote.value = null
  if (compiler.value.phase === 'failed') preloadCompiler()
  let result: Awaited<ReturnType<typeof compile>> | null = null
  try { result = await compile(text, board, show.step) } catch { /* said below */ }
  await show.shown()
  if (mine !== ticket) return
  if (!result || !result.ok) {
    const ours = result?.problems.find(q => q.ours); run.value = 'stopped'; problems.value = ours ? [] : result?.problems ?? []
    if (problems.value.length) show.wrong(problems.value)
    else runNote.value = compiler.value.phase === 'failed' ? 'The compiler could not be downloaded. Check the internet, then click Run again.' : ours ? `${ours.title} ${ours.help}` : 'The code could not be prepared. Click Run to try again.'
    if (runNote.value) making.value = null
    return
  }
  show.step('start'); await show.shown()
  if (mine !== ticket) return
  // The wiring may change meanwhile, but another board needs another program
  if (boardType(project.value) !== board) return startRun()
  making.value = null; problems.value = result.warnings ?? []
  started.value = { n: (started.value?.n ?? 0) + 1, project: project.value, program: result.program }
  sim.speed(speed.value); sim.run(project.value, result.program); run.value = 'running'
}
export function stopRun() {
  ticket++; making.value = null; if (run.value === 'stopped') return
  if (run.value === 'running') sim.stop()
  run.value = 'stopped'
}
export function restart() {
  if (run.value !== 'running') return void startRun()
  serialText.value = ''; sim.restart()
}
export const toggleRun = () => run.value === 'stopped' ? void startRun() : stopRun()
export const setSpeed = (s: Speed) => { speed.value = s; sim.speed(s) }
/** Undo and redo can change the wiring, so the circuit stops first */
export const stepBack = () => { stopRun(); undo() }
export const stepForward = () => { stopRun(); redo() }

const CHANGED = 'Code changed: click Run'
/** Changing the code stops the circuit: what runs is always what is written. The code box takes away only the messages of the changed lines. */
export function watchCode() {
  let last = code.peek()
  return effect(() => { const now = code.value; if (now === last) return; last = now; const told = run.peek() !== 'stopped' || runNote.peek() === CHANGED; if (run.peek() !== 'stopped') stopRun(); making.value = null; if (!codeBridge.peek() && problems.peek().length) problems.value = []; runNote.value = told ? CHANGED : null })
}
