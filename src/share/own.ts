// A teacher's own circuits: what goes from the planning page to the class server and to the students. Used by the page and by the server.
// Nothing here opens the file of the circuit. That is done where it is shown (src/lessons/own.ts), with the same checks as any file.

import type { Lesson } from '../lessons/types'

export interface OwnCircuit {
  /** Starts with own-, so that it can stand between the ids of the lessons */
  id: string
  title: string
  /** What the students should do after they have seen it run. Can be empty. */
  say: string
  /** The students make the wires themselves */
  build?: true
  /** Part types for the picture on the card */
  shows: string[]
  /** The text of a .banao file. Left out where only the name matters, such as on the teacher's list of students. */
  file?: string
  /** Banao checks the task. `text`: the printed text counts too. `v` changes with the answer. */
  check?: { v: string; text?: true }
  /** The finished circuit, as the text of a .banao file. Travels only where `file` does. */
  answer?: string
}
/** A short sign that tells two answers apart */
export const signOf = (s: string) => { let h = 5381; for (let i = 0; i < s.length; i++) h = Math.imul(h, 33) ^ s.charCodeAt(i); return (h >>> 0).toString(36) }
export const MOST_OWN = 5, MOST_FILE = 60_000, MOST_SAY = 1000
export const isOwn = (id: string) => /^own-[a-z0-9]{6}$/.test(id)
export const newOwnId = () => `own-${Array.from(crypto.getRandomValues(new Uint8Array(6)), b => (b % 36).toString(36)).join('')}`

const line = (x: unknown, most: number) => typeof x === 'string' ? x.replace(/[\p{Cc}\p{Cf}]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, most) : ''
const text = (x: unknown, most: number) => typeof x === 'string' ? x.replace(/\r\n?/g, '\n').replace(/[^\P{C}\n]/gu, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, most) : ''
/** Only what is known, in the known form. Circuits that are not among the chosen ids go. */
export function cleanOwn(x: unknown, ids: string[]): OwnCircuit[] {
  if (!Array.isArray(x)) return []
  const seen = new Set<string>()
  return x.slice(0, 50).flatMap((raw): OwnCircuit[] => {
    const c = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>, id = typeof c.id === 'string' ? c.id : ''
    if (!isOwn(id) || !ids.includes(id) || seen.has(id) || seen.size >= MOST_OWN) return []
    seen.add(id)
    const say = text(c.say, MOST_SAY), k = c.check && typeof c.check === 'object' ? c.check as Record<string, unknown> : null, check = say && k && typeof k.v === 'string' && /^[a-z0-9]{1,8}$/.test(k.v) ? { v: k.v, ...(k.text === true && { text: true as const }) } : null
    return [{ id, title: line(c.title, 60) || 'Our circuit', say, ...(c.build === true && { build: true as const }), shows: Array.isArray(c.shows) ? c.shows.filter((t): t is string => typeof t === 'string' && /^[a-z0-9-]{1,40}$/i.test(t)).slice(0, 2) : [], ...(typeof c.file === 'string' && c.file.length <= MOST_FILE && { file: c.file }), ...(check && { check }), ...(check && typeof c.answer === 'string' && c.answer.length <= MOST_FILE && { answer: c.answer }) }]
  })
}

interface WithOwn { title: string; ids: string[]; when: string; where: string; plain?: true; own?: OwnCircuit[] }
/** The plan as it goes to a class: only the circuits that are ticked */
export function chosenOnly<P extends WithOwn>(p: P): P { const { own, ...rest } = p, of = own?.filter(c => p.ids.includes(c.id)); return { ...rest, ...(of?.length && { own: of }) } as P }
/** Do students of this class have exactly this plan? The files are not compared: a circuit with the same id has the same file. */
export function samePlan(a: WithOwn, b: WithOwn): boolean {
  const flat = (p: WithOwn) => JSON.stringify([p.title, p.ids, p.when, p.where, !!p.plain, (p.own ?? []).filter(c => p.ids.includes(c.id)).map(c => [c.id, c.title, c.say, !!c.build, c.check?.v, !!c.check?.text])])
  return flat(a) === flat(b)
}
/** Only the name and the picture, for lists and for certificates */
export const ownStub = (c: Pick<OwnCircuit, 'id' | 'title' | 'shows'>): Lesson => ({ id: c.id, kind: 'lesson', n: 99, title: c.title, about: 'Your own circuit', shows: c.shows, teaches: [], start: { format: 'banao', formatVersion: 1, meta: { title: c.title, author: '', notes: '' }, parts: [], wires: [], code: [], view: { mode: '2d', center: [0, 0], zoom: 1 } }, steps: [] })
