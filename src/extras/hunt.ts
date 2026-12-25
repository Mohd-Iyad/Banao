// The game "find the fault": starts it, watches every try, and brings the person's own circuit back at the end
import { effect, signal } from '@preact/signals'
import { started, stopRun } from '../app/actions'
import { goBench } from '../app/place'
import { canRedo, canUndo, code, controls, lessonId, project, screen, searching, view } from '../app/store'
import { findLines } from '../code/text'
import { compile } from '../compiler/client'
import type { Hint, Target } from '../lessons/types'
import { pointed } from '../lessons/state'
import { librariesOf, usedBy } from '../libraries/library'
import type { Project } from '../model/types'
import { boardOf } from '../parts/boards'
import { saveNow } from '../save/store'
import type { Controls, Recording } from './behaviour'
import { GOAL, hide, type Original, repaired, type Tools } from './hideFault'
import type { Level, Mistake } from './mistakes'
import type { Answer, Ask } from './worker'

export interface Hunt {
  own: Project; controls: Controls; original: Original; mistake: Mistake; level: Level
  since: number; /** Seconds it took, once it is over */ took: number | null
  tries: number; hints: number
  state: 'looking' | 'checking' | 'not yet' | 'found' | 'answer'
}
/** Null when nobody is looking for a fault. While it is set, the page must not explain what is wrong. */
export const hunt = signal<Hunt | null>(null)
export const hiding = signal(false)

const KEY = 'banao.hunt'
let ticket = 0, asked = 0, worker: Worker | null = null
/** The circuit as it was tried last, and the last project seen on the workbench */
let tried: Project | null = null, last: Project | null = null
const waiting = new Map<number, (a: Answer) => void>()

function stopWorker() { worker?.terminate(); worker = null; for (const [id, f] of waiting) f({ id, failed: true }); waiting.clear() }
const record: Tools['record'] = (project, program, phases, seed) => new Promise<Recording>((done, fail) => {
  if (!worker) {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' })
    worker.onmessage = (e: MessageEvent<Answer>) => { const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data) }
    worker.onerror = stopWorker
  }
  const id = ++asked; waiting.set(id, a => 'recording' in a ? done(a.recording) : fail(new Error('The hidden copy stopped')))
  worker.postMessage({ id, project, program, phases, seed } satisfies Ask)
})

const change = (h: Partial<Hunt>) => { if (hunt.peek()) hunt.value = { ...hunt.peek()!, ...h } }
const show = (p: Project, c: Controls) => { last = tried = p; goBench(p); controls.value = c }

/** Hides a fault in the circuit on the workbench. Returns why not, in plain words, or null when the game has begun. */
export async function startHunt(level: Level, original?: Original): Promise<string | null> {
  const mine = ++ticket, own = hunt.peek()?.own ?? project.peek(), now = hunt.peek()?.controls ?? controls.peek(); stopRun(); hiding.value = true
  try {
    if (!await saveNow()) return 'Your circuit could not be saved in this browser. Open File and click Export project first, so that it cannot get lost.'
    const r = await hide(own, { level, seed: Math.floor(Math.random() * 2 ** 31), controls: now, original }, {
      record, stopped: () => mine !== ticket, compile: async (text, board) => { const c = await compile(text, board, undefined, usedBy(text, await librariesOf(own))); return c.ok ? c.program : null },
    })
    if (mine !== ticket) return null
    if (!r.ok) return r.why
    hunt.value = { own, controls: now, original: r.original, mistake: r.mistake, level, since: Date.now(), took: null, tries: 0, hints: 0, state: 'looking' }
    show(r.broken, now); return null
  } catch { return mine === ticket ? 'The fault could not be hidden this time. Please try again.' : null } finally { if (mine === ticket) hiding.value = false }
}
export function cancelHiding() { ticket++; stopWorker(); hiding.value = false }

/** The end of the game: the person's own circuit is back, exactly as it was */
export function stopHunt() {
  const h = hunt.peek(); if (!h) return
  ticket++; stopWorker(); stopRun(); pointed.value = null; hunt.value = null; show(h.own, h.controls)
}
export const secondsOf = (h: Hunt) => h.took ?? Math.floor((Date.now() - h.since) / 1000)

export function nextHint() { const h = hunt.peek(); if (h && h.hints < 3) { change({ hints: h.hints + 1 }); pointAt(h.mistake.hints[h.hints]) } }
export function showAnswer() { const h = hunt.peek(); if (h) { change({ state: 'answer', took: secondsOf(h) }); pointAt(h.mistake.answer) } }

/** Points at what a hint means. A line that is in the code twice is found from the line before it. */
export function pointAt(hint: Hint) {
  if (!hint.point) { pointed.value = null; return }
  let at: Target = hint.point.at
  const e = hunt.peek()?.mistake.edits[0]
  if ('line' in at && e?.what === 'line') {
    const lines = code.peek().split('\n'), n = e.at + 1, only = (k: number) => !!lines[k - 1]?.trim() && findLines(code.peek(), lines[k - 1].trim())?.[0] === k; let k = n; while (k > 1 && !only(k)) k--
    if (!lines[n - 1]?.trim()) return
    at = k === n ? { line: lines[n - 1].trim() } : { line: lines[k - 1].trim(), to: lines[n - 1].trim() }
  } else if (!('el' in at)) view.value = '2d'
  pointed.value = { ...hint.point, at }
}

const differs = (a: Project, b: Project) => a.parts !== b.parts || a.wires !== b.wires || a.code[0]?.text !== b.code[0]?.text
async function judge(p: Project, program: Parameters<typeof repaired>[1]) {
  const h = hunt.peek(); if (!h || h.took !== null || !tried || !differs(p, tried)) return
  const mine = ++ticket; tried = p; change({ state: 'checking', tries: h.tries + 1 })
  let ok = false; try { ok = await repaired(p, boardOf(p) ? program : null, h.original, { record }) } catch { if (mine === ticket) change({ state: 'looking', tries: h.tries }); return }
  if (mine === ticket) change(ok ? { state: 'found', took: secondsOf(h) } : { state: 'not yet' })
}

const keep = () => { try { const h = hunt.peek(); if (h) sessionStorage.setItem(KEY, JSON.stringify(h)); else sessionStorage.removeItem(KEY) } catch { /* storage is full or off: only a reload would miss it */ } }
function restore() {
  try {
    const h = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Hunt | null; if (!h) return
    if (project.peek().meta.goal !== GOAL || !h.own?.parts || !h.mistake?.hints) return sessionStorage.removeItem(KEY)
    last = tried = project.peek(); hunt.value = h.state === 'checking' ? { ...h, state: 'looking' } : h
  } catch { /* nothing to go on with */ }
}

let watching = false
/** Call when the workbench is on the page */
export function watchHunt() {
  if (watching) return; watching = true
  restore(); let n = started.peek()?.n ?? 0
  effect(() => { hunt.value; keep() })
  effect(() => { const h = hunt.value; searching.value = !!h && h.took === null && screen.value === 'bench' && !lessonId.value })
  effect(() => { const go = started.value; if (go && go.n !== n) { n = go.n; if (screen.peek() === 'bench') void judge(go.project, go.program) } })
  effect(() => { // another project was opened: that game is over
    const p = project.value, bench = screen.value === 'bench' && !lessonId.value; if (!bench || !hunt.peek()) return
    if (p !== last && !canUndo.value && !canRedo.value) { ticket++; hunt.value = null }
    last = p
  })
}
