// Keeps the work on the screen safe in this browser. Nothing is sent anywhere.
import { effect, signal, untracked } from '@preact/signals'
import { goBench } from '../app/place'
import { canRedo, canUndo, edit, lessonId, project, saved, undo, view } from '../app/store'
import type { Project } from '../model/types'
import * as db from './db'
import { fromFile, toFile } from './file'
import { pictureOf } from './picture'

/** Why saving does not work right now, in plain words */
export const saveProblem = signal('')
/** The text of a file from a newer Banao, while it is open. It can be looked at and run, not changed. */
export const readOnly = signal<string | null>(null)
/** Goes up when someone tries to change a read-only project */
export const refusedChange = signal(0)
/** The project on the screen, as listed in My projects. Null while there is nothing saved. */
export const current = signal<string | null>(null)

const WAIT = 1000, AGAIN = 5000, TAB = 'banao.saved'
/** stored: it is in the database. scratch: a lesson, whose work stays in its tab only. */
interface Slot extends db.Work { stored: boolean; edited: boolean; scratch: boolean }
const all = new Set<Slot>()
const newSlot = (x: Partial<Slot> = {}): Slot => { const s = { id: db.newId(), n: 0, marks: [], fresh: true, copy: false, stored: false, edited: false, scratch: false, ...x }; all.add(s); return s }

let slot = newSlot(), last: Project | null = null, timer = 0
/** Going from the workbench to a lesson and back shows the same project again: it must stay one entry in My projects */
const slots = new WeakMap<Project, Slot>(), newer = new WeakMap<Project, string>()
/** Work that is not in the database yet. Usually one project; more if saving failed and another was opened. */
const waiting = new Map<Slot, Project>()
/** One thing at a time, in order */
let line: Promise<unknown> = Promise.resolve()
const inTurn = <T>(work: () => Promise<T>): Promise<T> => { const p = line.then(work); line = p.catch(() => {}); return p }

/** The project as it should be stored: with the view people are looking at */
export const snapshot = (p = project.value): Project => p.view.mode === view.value ? p : { ...p, view: { ...p.view, mode: view.value } }

// After a reload the tab shows the same project again, but as a new object. Its contents say which entry it was.
interface Trace { print: string; id: string; n: number; marks: string[] }
const print = (p: Project) => { let a = 5381, b = 52711; const t = toFile({ ...p, view: { mode: '2d', center: [0, 0], zoom: 1 } }); for (let i = 0; i < t.length; i++) { const c = t.charCodeAt(i); a = Math.imul(a, 33) ^ c; b = Math.imul(b, 31) ^ c } return `${t.length}.${a >>> 0}.${b >>> 0}` }
const traces = (): Trace[] => { try { const t = JSON.parse(sessionStorage.getItem(TAB) ?? '[]'); return Array.isArray(t) ? t : [] } catch { return [] } }
function trace(s: Slot, p: Project | null, marks = s.marks) {
  const others = traces().filter(t => t.id !== s.id)
  try { sessionStorage.setItem(TAB, JSON.stringify([...(p ? [{ print: print(p), id: s.id, n: s.n, marks }] : []), ...others].slice(0, 30))) } catch { /* storage is off: after a reload the work is a second entry */ }
}

function show() {
  saved.value = waiting.has(slot) ? saveProblem.value ? 'failed' : 'saving' : slot.stored ? 'saved' : 'new'
  current.value = slot.stored ? slot.id : null
}
const plan = (ms: number) => { timer ||= window.setTimeout(() => void saveNow(), ms) }

const reason = (e: unknown) => (e as Error | null)?.name === 'QuotaExceededError'
  ? 'There is no room left on this computer. Export your project to keep it, or delete old ones in My projects.'
  : 'This browser is not letting Banao save. Export your project to keep it.'

/** Writes everything that is waiting. False if the browser would not let us; the work stays here and is tried again. */
export function saveNow(closing = false): Promise<boolean> {
  clearTimeout(timer); timer = 0
  return inTurn(async () => {
    for (const [s, p] of waiting) {
      const mark = db.newId()
      trace(s, p, [...s.marks, mark])
      try {
        const content = { name: p.meta.title, text: toFile(p), picture: pictureOf(p), changed: s.edited }
        const work = closing && s.edited ? await db.putLast(s, mark, content).catch(() => db.put(s, mark, content)) : await db.put(s, mark, content)
        if (work.id !== s.id) trace(s, null)
        const same = waiting.get(s) === p; if (same) waiting.delete(s)
        Object.assign(s, work, { stored: true, edited: !same && s.edited }); trace(s, waiting.get(s) ?? p)
        saveProblem.value = ''
      } catch (e) { saveProblem.value = reason(e); show(); plan(AGAIN); return false }
    }
    show(); return true
  })
}

function slotFor(p: Project): Slot {
  const known = slots.get(p); if (known) { known.fresh = true; return known }
  if (lessonId.value) return newSlot({ scratch: true })
  const seen = traces(), was = seen.length ? seen.find(t => t.print === print(p)) : undefined
  if (!was) return newSlot()
  const s = newSlot({ id: was.id, n: was.n, marks: was.marks, stored: true }); waiting.set(s, p); plan(WAIT) // the last write may have been cut off by the reload
  return s
}
function changed(p: Project) {
  const before = last; last = p; if (p === before) return
  if (!canUndo.value && !canRedo.value) { // another project was opened
    if (waiting.size) void saveNow()
    slot = slotFor(p); slots.set(p, slot); readOnly.value = newer.get(p) ?? null; show(); return
  }
  const work = !before || p.parts !== before.parts || p.wires !== before.wires || p.code !== before.code || p.meta !== before.meta
  if (readOnly.value !== null && work) { last = before; undo(); refusedChange.value++; return }
  slots.set(p, slot); if (readOnly.value !== null) newer.set(p, readOnly.value)
  if (slot.scratch || readOnly.value !== null || (!work && !slot.stored && !waiting.has(slot))) return // nothing worth keeping
  waiting.set(slot, snapshot(p)); slot.edited ||= work; show(); plan(WAIT)
}

let started = false
/** Call once when the page starts */
export function startSaving() {
  if (started) return
  started = true; last = canUndo.value ? null : project.value; if (last) { slot = slotFor(last); slots.set(last, slot); show() }
  effect(() => { const p = project.value; untracked(() => changed(p)) })
  const leave = () => { if (waiting.size) void saveNow(true) }
  db.open().catch(() => {}) // ready before it is needed
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') leave() })
  addEventListener('pagehide', leave)
  addEventListener('beforeunload', e => { leave(); if (saveProblem.value && waiting.size) e.preventDefault() })
}

/** Shows a project from a file on the workbench. Call saveNow() first. */
export function showFile(p: Project, newerText?: string) { if (newerText !== undefined) newer.set(p, newerText); goBench(p) }
/** A changeable copy of a read-only project */
export function copyToChange() {
  if (readOnly.value === null) return
  readOnly.value = null; edit(p => ({ ...p, meta: { ...p.meta, title: `${p.meta.title} (copy)` } }))
}

export type Opened = { ok: true; notes: string[] } | { ok: false; why: string }
export async function openSaved(id: string): Promise<Opened> {
  await saveNow()
  let got: Awaited<ReturnType<typeof db.get>>
  try { got = await inTurn(() => db.get(id)) } catch (e) { return { ok: false, why: reason(e) } }
  if (!got) return { ok: false, why: 'This project is not on this computer any more.' }
  const r = fromFile(got.text); if (!r.ok) return r
  slots.set(r.project, newSlot({ id, n: got.card.n, marks: [got.card.mark], copy: !!got.card.copy, stored: true })); goBench(r.project)
  return { ok: true, notes: r.notes }
}

export const listProjects = () => inTurn(db.cards)
export const listVersions = (id: string) => inTurn(() => db.versions(id))
export async function renameProject(id: string, name: string) {
  if (id === current.value) { edit(p => ({ ...p, meta: { ...p.meta, title: name } })); await saveNow(); return }
  await inTurn(() => db.rename(id, name, text => { const r = fromFile(text); return r.ok ? toFile({ ...r.project, meta: { ...r.project.meta, title: name } }) : text }))
}
export async function goBackTo(id: string, n: number): Promise<Opened> { await saveNow(); await inTurn(() => db.goBack(id, n)); return openSaved(id) }

const forget = (s: Slot) => { waiting.delete(s); trace(s, null); Object.assign(s, { stored: false, n: 0, marks: [], fresh: true }); if (!waiting.size) saveProblem.value = '' }
export async function deleteProject(id: string) { const r = await inTurn(() => db.remove(id)); for (const s of all) if (s.id === id) forget(s); show(); return r }
export async function undoDelete(r: db.Removed) {
  await inTurn(() => db.putBack(r))
  if (r.card.id === slot.id && !slot.stored && !waiting.has(slot)) { Object.assign(slot, { stored: true, n: r.card.n, marks: [r.card.mark] }); show() }
}
/** Takes every project off this computer. What is on the screen stays there, and is saved again only if it is changed. */
export async function clearAll() {
  await inTurn(async () => { await db.clear(); for (const s of all) forget(s) })
  try { sessionStorage.removeItem(TAB) } catch { /* storage is off */ }
  show()
}
