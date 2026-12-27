// Everything the page shows comes from these signals. Change the circuit or code only through edit(), so undo always works.
import { batch, computed, signal } from '@preact/signals'
import type { PhoneView } from '../sim/phone'
import type { CodeProblem, CompilerState } from '../compiler/types'
import { boardIds, codeOf, withCode } from '../model/code'
import { buildNets } from '../model/nets'
import { emptyProject, type Project } from '../model/types'
import { PARTS } from '../parts'
import { langOf } from '../python/files'
import type { Talk } from '../sim/mqtt'
import type { Fault, Frame, ScopeSettings, Speed } from '../sim/protocol'

export type Screen = 'load' | 'hello' | 'lessons' | 'lesson' | 'bench' | 'credits' | 'real' | 'organise'
export const screen = signal<Screen>('load')
export const lessonId = signal<string | null>(null)
export const mode = computed<'workshop' | 'advanced'>(() => screen.value === 'bench' ? 'advanced' : 'workshop')

export const project = signal<Project>(emptyProject())
export const nets = computed(() => buildNets(project.value, PARTS))
const picked = signal<string | null>(null)
/** The board whose code and serial text are on screen, and the first one. Only the first one can have blocks. */
export const boards = computed(() => boardIds(project.value))
export const board = computed(() => boards.value.find(id => id === picked.value) ?? boards.value[0])
/** The language of the code on screen */
export const lang = computed(() => langOf(project.value, board.value))
export const code = computed(() => codeOf(project.value, board.value))
export const view = signal<'2d' | '3d'>('2d')
/** Ids of selected parts and wires */
export const selected = signal<string[]>([])

export type RunState = 'stopped' | 'compiling' | 'running'
export const run = signal<RunState>('stopped')
export const speed = signal<Speed>(1)
export const frame = signal<Frame | null>(null)
/** All serial text since Run, newest last, at most 20,000 characters */
export const serialText = signal('')
/** The serial text of the boards that are not on screen */
export const otherText: Record<string, string> = {}
export const forgetText = () => { for (const id in otherText) delete otherText[id]; serialText.value = '' }
export const faults = signal<Fault[]>([])
export const problems = signal<CodeProblem[]>([])
/** On while someone looks for a hidden fault */
export const searching = signal(false)
/** The faults to show. Hidden faults are always safe, so in that game a warning may be the answer, and danger only comes from the person's own changes. */
export const shownFaults = computed(() => searching.value ? faults.value.filter(f => f.level === 'part') : faults.value)
export const shownProblems = computed(() => searching.value && problems.value.some(p => p.soft) ? problems.value.filter(p => !p.soft) : problems.value)
export const compiler = signal<CompilerState>({ phase: 'idle' })
/** Values people have set on controls, "pot1.turn" -> 0.4. Kept when the circuit stops. */
export const controls = signal<Record<string, number | boolean>>({})
export const scope = signal<ScopeSettings>({ on: false, a: null, b: null, ground: null, secPerDiv: 0.001, coupling: ['dc', 'dc'], trigger: { channel: 0, level: 2.5, edge: 'rise', mode: 'auto' } })
export const saved = signal<'saved' | 'saving' | 'failed' | 'new'>('new')
export const instrumentsOpen = signal(false)

/** Set while a file from a newer Banao is open: it can be looked at but not changed. Holds the file's text. */
export const readOnly = signal<string | null>(null)
/** Goes up each time a change was refused because of that */
export const refusedChange = signal(0)

const past = signal<Project[]>([]), future = signal<Project[]>([])
export const canUndo = computed(() => past.value.length > 0), canRedo = computed(() => future.value.length > 0)
let lastKey = '', lastTime = 0
/** Change the project. Edits with the same `key` within a second count as one step for undo (typing, dragging). */
export function edit(change: (p: Project) => Project, key = '') {
  const before = project.value, after = change(before); if (after === before) return
  if (readOnly.value !== null) { refusedChange.value++; return }
  const now = Date.now(), same = key !== '' && key === lastKey && now - lastTime < 1000; lastKey = key; lastTime = now
  batch(() => { if (!same) past.value = [...past.value.slice(-199), before]; future.value = []; project.value = after })
}
export const setCode = (text: string, key = 'code') => edit(p => withCode(p, text, board.value), key)
/** Shows the code and the serial text of this board */
export function showBoard(id: string) {
  const old = board.peek(); if (id === old || !boards.peek().includes(id)) return
  batch(() => { if (old) otherText[old] = serialText.peek(); picked.value = id; serialText.value = otherText[id] ?? ''; delete otherText[id]; problems.value = []; lastKey = '' })
}
/** An undo in the code of a board that is not on screen shows that board */
const follow = (was: Project) => { const p = project.peek(), all = boards.peek(), changed = all.filter(id => codeOf(was, id) !== codeOf(p, id)); if (changed.length && !changed.includes(board.peek()!) && was.parts === p.parts) showBoard(changed[0]) }
export function undo() { const p = past.value.at(-1); if (p) batch(() => { future.value = [project.value, ...future.value]; past.value = past.value.slice(0, -1); const was = project.peek(); project.value = p; lastKey = ''; follow(was) }) }
export function redo() { const p = future.value[0]; if (p) batch(() => { past.value = [...past.value, project.value]; future.value = future.value.slice(1); const was = project.peek(); project.value = p; lastKey = ''; follow(was) }) }
/** After this, Undo and Redo cannot bring anything back */
export function forgetPast() { batch(() => { past.value = []; future.value = []; lastKey = '' }) }
/** Show another project. Undo history starts again. */
/** What went through the message server since Run, newest last */
export const talks = signal<(Talk & { n: number; by?: 'you' | 'other' })[]>([])
/** What the phone beside the board shows. Null: no Bluetooth yet. */
export const phone = signal<PhoneView | null>(null)
/** Pages that the browser may not read for the sketch: the address, and the text that somebody pasted, or null */
export const shutPages = signal<Record<string, string | null>>({})
/** Goes up when another circuit comes on the table */
export const table = signal(0)
export function openProject(p: Project) { batch(() => { table.value++; project.value = p; picked.value = null; past.value = []; future.value = []; selected.value = []; controls.value = {}; talks.value = []; phone.value = null; shutPages.value = {}; forgetText(); frame.value = null; faults.value = []; problems.value = []; view.value = p.view.mode; lastKey = '' }) }
