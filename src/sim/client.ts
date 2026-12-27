// The page's side of the simulation. Fills frame, serialText, faults and run in the store.
import { batch, effect } from '@preact/signals'
import * as store from '../app/store'
import type { Project, Ref } from '../model/types'
import { cannotSolve } from './faults'
import type { FromWorker, Job, ToWorker } from './messages'
import type { Talk } from './mqtt'
import { readReply } from './net'
import type { SocketSays } from './socket'
import type { Fault, Frame, LogicSettings, ScopeSettings, SimApi, Speed, WebReply } from './protocol'

const SERIAL_MAX = 20_000
let runner: Worker | null = null, helper: Worker | null = null, checking: { worker: Worker; fail(e: Error): void } | null = null, run = 0, jobs = 0
let speed: Speed = 1, scope: ScopeSettings | null = null, logic: LogicSettings | null = null, meter: [Ref, Ref] | null = null, probe: Ref | null = null
/** How long a visitor waits for the board */
const VISIT_MS = 8000
const visits = new Map<number, (r: WebReply | null) => void>(); let visitors = 0
const lines = new Map<number, (says: SocketSays) => void>()
const waiting = new Map<number, { done(x: unknown): void; fail(e: Error): void }>()

const start = (listen: (m: FromWorker) => void) => { const w = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' }); w.onmessage = e => listen(e.data as FromWorker); return w }
const live = () => runner ??= Object.assign(start(hear), { onerror: () => { runner?.terminate(); runner = null; broke() } })
const tell = (m: ToWorker) => { if (store.run.peek() === 'running') live().postMessage(m) }
const broke = () => batch(() => { run++; store.run.value = 'stopped'; store.faults.value = [cannotSolve()] })

function hear(m: FromWorker) {
  if (!('run' in m) || m.run !== run) return
  if ('failed' in m) return broke()
  if ('page' in m) { const r = readReply(m.page); visits.get(r.id)?.(r); return }
  if ('talk' in m) return heard(m.talk)
  if ('socket' in m) { const { id, is } = m.socket, hear = lines.get(id); if (is === 'close') lines.delete(id); hear?.(m.socket); return }
  if ('phone' in m) { store.phone.value = m.phone; return }
  if ('shut' in m) { if (!(m.shut in store.shutPages.peek())) store.shutPages.value = { ...store.shutPages.peek(), [m.shut]: null }; return }
  live().postMessage({ do: 'shown' } satisfies ToWorker)
  show(m.frame)
}
const MOST_TALKS = 100; let talked = 0
const heard = (t: Talk, by?: 'you' | 'other') => { store.talks.value = [...store.talks.peek(), { ...t, n: ++talked, ...(by && { by }) }].slice(-MOST_TALKS) }
const pages = () => tell({ do: 'pasted', pages: Object.fromEntries(Object.entries(store.shutPages.peek()).filter((e): e is [string, string] => e[1] !== null)) })
const same = (a: Fault[], b: Fault[]) => a.length === b.length && a.every((f, i) => f.id === b[i].id && f.explain === b[i].explain && f.level === b[i].level)
const show = (f: Frame) => batch(() => {
  store.frame.value = f
  const add = (old: string, more: string) => (old + more).slice(-SERIAL_MAX), here = store.board.peek()
  for (const [id, { serial }] of Object.entries(f.boards ?? {})) if (serial && id !== here) store.otherText[id] = add(store.otherText[id] ?? '', serial)
  const mine = (f.boards?.[here ?? ''] ?? f).serial; if (mine) store.serialText.value = add(store.serialText.peek(), mine)
  if (!same(store.faults.peek(), f.faults)) store.faults.value = f.faults
})

function ask<T>(job: Job): Promise<T> {
  helper ??= Object.assign(start(m => { if (!('job' in m)) return; const w = waiting.get(m.job); waiting.delete(m.job); if ('error' in m) w?.fail(new Error(m.error)); else w?.done(m.result) }), {
    onerror: () => { helper?.terminate(); helper = null; for (const w of waiting.values()) w.fail(new Error('The simulation stopped')); waiting.clear() },
  })
  const id = ++jobs, w = helper
  return new Promise<T>((done, fail) => { waiting.set(id, { done: done as (x: unknown) => void, fail }); w.postMessage({ do: 'job', id, job } satisfies ToWorker) })
}

/** Each check gets a worker of its own, so it can be stopped at any moment and its memory is given back */
function checkAlone<T>(job: Job): Promise<T> {
  sim.cancelCheck()
  return new Promise<T>((done, fail) => {
    const mine = { worker: start(m => { if (!('job' in m) || checking !== mine) return; close(); if ('error' in m) fail(new Error(m.error)); else done(m.result as T) }), fail }
    const close = () => { mine.worker.terminate(); if (checking === mine) checking = null }
    mine.worker.onerror = () => { close(); fail(new Error('The simulation stopped')) }
    checking = mine; mine.worker.postMessage({ do: 'job', id: ++jobs, job } satisfies ToWorker)
  })
}

export const sim: SimApi = {
  run(project, program, chip, others) {
    run++; lines.clear(); batch(() => { store.frame.value = null; store.forgetText(); store.talks.value = []; store.phone.value = null; store.faults.value = []; store.run.value = 'running' })
    pages()
    tell({ do: 'run', id: run, project, program, chip, others, look: store.board.peek(), controls: store.controls.peek(), speed, scope, logic, probe, meter, hidden: document.hidden, seed: 1 + Math.floor(Math.random() * 1e6), table: store.table.peek() })
  },
  // The page stops at once. Frames still on their way are not shown, and the last picture stays, with any damage.
  stop() { tell({ do: 'stop' }); run++; store.run.value = 'stopped' },
  restart() { tell({ do: 'restart' }) },
  speed(s) { speed = s; tell({ do: 'speed', speed: s }) },
  nextLine() { tell({ do: 'next' }) },
  control(part, control, value) {
    const name = `${part}.${control}`
    if (store.controls.peek()[name] !== value) store.controls.value = { ...store.controls.peek(), [name]: value }
    tell({ do: 'control', part, control, value })
  },
  serial(text) { tell({ do: 'serial', text, board: store.board.peek() }) },
  message(topic, text, by = 'you') { heard({ do: 'send', topic, text }, by); tell({ do: 'message', topic, text }) },
  phone(what) { tell({ do: 'phone', what }) },
  paste(url, text) { store.shutPages.value = { ...store.shutPages.peek(), [url]: text }; pages() },
  visit(method, path, body = '', type = '') {
    const id = ++visitors
    return new Promise(done => {
      const end = (r: WebReply | null) => { clearTimeout(late); visits.delete(id); done(r) }, late = setTimeout(end, VISIT_MS, null)
      visits.set(id, end); tell({ do: 'visit', text: [id, method, path.replace(/\s/g, '%20'), body].join('\n'), ...(type && { type }) })
    })
  },
  line(path, port, stream, hear) {
    const id = ++visitors; lines.set(id, hear); tell({ do: 'socket', what: stream ? 'stream' : 'open', id, text: path.replace(/\s/g, '%20'), port })
    return { say: text => tell({ do: 'socket', what: 'text', id, text }), close() { if (lines.delete(id)) tell({ do: 'socket', what: 'close', id }) } }
  },
  replacePart(part) {
    tell({ do: 'replace', part }); const f = store.frame.peek()
    batch(() => { if (f?.parts[part]?.broken) store.frame.value = { ...f, parts: { ...f.parts, [part]: { ...f.parts[part], broken: false } } }; store.faults.value = store.faults.peek().filter(x => x.at.part !== part || x.kind !== 'burned') })
  },
  scope(s) { scope = s; tell({ do: 'scope', scope: s }) },
  logic(s) { logic = s; tell({ do: 'logic', logic: s }) },
  probe(at) { probe = at; tell({ do: 'probe', at }) },
  ammeter(between) { meter = between; tell({ do: 'meter', between }) },
  measure: (project, m) => ask({ do: 'measure', project, measure: m, controls: store.controls.peek() }),
  /** Always on the stand-in chip, which is much faster */
  check: (project, program, check) => checkAlone({ do: 'check', project, program: program && { ...program, app: undefined }, check }),
  cancelCheck() { const c = checking; checking = null; c?.worker.terminate(); c?.fail(new Error('Cancelled')) },
  inspect: project => ask({ do: 'inspect', project }),
}

/** After a change to the circuit, faults that were fixed go away. New ones only appear when the circuit runs. */
if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => tell({ do: 'hidden', hidden: document.hidden }))
  effect(() => { const board = store.board.value; if (board) tell({ do: 'look', board }) })
  let shown: Project | null = null
  effect(() => {
    const p = store.project.value, old = shown; shown = p
    if (!old || (old.parts === p.parts && old.wires === p.wires) || !store.faults.peek().length || store.run.peek() !== 'stopped') return
    void sim.inspect(p).then(left => { if (store.project.peek() !== p || store.run.peek() !== 'stopped') return; const ids = new Set(left.map(f => f.id)); store.faults.value = store.faults.peek().filter(f => ids.has(f.id) || (f.kind === 'burned' && p.parts.some(x => x.id === f.at.part))) }).catch(() => {})
  })
}
