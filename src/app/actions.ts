// Run, Stop and Restart. Everything that starts the circuit goes through here.
import { effect, signal } from '@preact/signals'
import { compile, preloadCompiler } from '../compiler/client'
import type { Program } from '../compiler/types'
import type { Project } from '../model/types'
import { sim } from '../sim/client'
import type { Speed } from '../sim/protocol'
import { code, compiler, faults, frame, problems, project, redo, run, serialText, speed, undo } from './store'

/** What is running now, or ran last. `n` goes up with every start. */
export const started = signal<{ n: number; project: Project; program: Program } | null>(null)
/** Why the last Run did not start, when it is not a mistake in the code */
export const runNote = signal<string | null>(null)
let ticket = 0

export async function startRun() {
  const mine = ++ticket, text = code.value
  if (run.value === 'running') sim.stop()
  run.value = 'compiling'; problems.value = []; faults.value = []; serialText.value = ''; frame.value = null; runNote.value = null
  if (compiler.value.phase === 'failed') preloadCompiler()
  let result: Awaited<ReturnType<typeof compile>> | null = null
  try { result = await compile(text) } catch { /* said below */ }
  if (mine !== ticket) return
  if (!result || !result.ok) {
    run.value = 'stopped'; problems.value = result?.problems ?? []
    if (!problems.value.length) runNote.value = compiler.value.phase === 'failed' ? 'The compiler could not be downloaded. Check the internet, then click Run again.' : 'The code could not be prepared. Click Run to try again.'
    return
  }
  problems.value = result.warnings ?? []
  started.value = { n: (started.value?.n ?? 0) + 1, project: project.value, program: result.program }
  sim.speed(speed.value); sim.run(project.value, result.program); run.value = 'running'
}
export function stopRun() {
  ticket++; if (run.value === 'stopped') return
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

/** Changing the code stops the circuit: what runs is always what is written */
export function watchCode() {
  let last = code.peek()
  return effect(() => { const now = code.value; if (now === last) return; last = now; if (run.peek() !== 'stopped') stopRun(); if (problems.peek().length) problems.value = []; runNote.value = null })
}
