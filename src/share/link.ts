// Links that carry everything themselves. What stands behind the # never leaves the browser, so no server sees or keeps it.
import { LIMITS } from '../model/types'
import { chosenOnly, cleanOwn, isOwn, type OwnCircuit } from './own'

/** A workshop that an organiser put together. `when` is a date, a time or both (2027-01-30T10:00), `where` is free text. */
export interface Plan { title: string; ids: string[]; when: string; where: string; /** Without certificates */ plain?: true; /** The teacher's own circuits. Those that are chosen have their id in `ids`. */ own?: OwnCircuit[] }
export type Shared = { kind: 'project'; packed: string } | { kind: 'plan'; plan: Plan; /** The teacher's own circuits, still packed */ own?: string } | { kind: 'class'; id: string }

/** Longer links work in a browser, but some chat and mail programs cut them */
export const LONG = 6000
const MAX = { title: 80, field: 80, ids: 60 }

const toBase = (b: Uint8Array) => { let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return btoa(s).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '') }
const fromBase = (s: string) => Uint8Array.from(atob(s.replaceAll('-', '+').replaceAll('_', '/')), c => c.charCodeAt(0))

async function through(bytes: Uint8Array<ArrayBuffer>, stream: CompressionStream | DecompressionStream, most: number): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream as ReadableWritablePair<Uint8Array<ArrayBuffer>, Uint8Array<ArrayBuffer>>).getReader(), parts: Uint8Array<ArrayBuffer>[] = []
  let size = 0
  for (;;) {
    const { done, value } = await reader.read(); if (done) break
    size += value.length; if (size > most) { await reader.cancel(); throw new Error('too big') } // a short link can unpack to something huge
    parts.push(value)
  }
  return new Uint8Array(await new Blob(parts).arrayBuffer())
}

/** The text of a .banao file, small enough for a link */
export async function pack(file: string): Promise<string> {
  return toBase(await through(new TextEncoder().encode(JSON.stringify(JSON.parse(file))), new CompressionStream('deflate-raw'), Infinity))
}
/** Throws if the link was cut or changed on its way */
export async function unpack(packed: string): Promise<string> {
  return new TextDecoder('utf-8', { fatal: true }).decode(await through(fromBase(packed), new DecompressionStream('deflate-raw'), LIMITS.bytes))
}

/** This page without anything behind it */
const page = () => location.origin + location.pathname
export const projectLink = async (file: string, at = page()) => `${at}#p=${await pack(file)}`
export function planLink(p: Plan, at = page()): string {
  const q = new URLSearchParams({ w: p.ids.join('.') })
  if (p.title) q.set('t', p.title); if (p.when) q.set('d', p.when); if (p.where) q.set('at', p.where); if (p.plain) q.set('n', '1')
  return `${at}#${q}`
}

/** The same with the teacher's own circuits in it. They make it long. */
export async function groupLink(p: Plan, at = page()): Promise<string> {
  const own = chosenOnly(p).own; return planLink(p, at) + (own ? `&o=${await pack(JSON.stringify(own))}` : '')
}
/** Throws if the link was cut or changed on its way */
export async function withOwn(plan: Plan, packed?: string): Promise<Plan> {
  const own = packed === undefined ? [] : cleanOwn(JSON.parse(await unpack(packed)), plan.ids).filter(c => c.file), ids = plan.ids.filter(i => !isOwn(i) || own.some(c => c.id === i))
  if (ids.length !== plan.ids.length) throw new Error('a circuit is missing')
  return { ...plan, ids, ...(own.length && { own }) }
}

const line = (v: string | null, most: number) => (v ?? '').replace(/[\p{C}\s]+/gu, ' ').trim().slice(0, most)
/** What a link asks for. Null if it is an ordinary address. `known`: the lessons this Banao has. */
export function readHash(hash: string, known: string[]): Shared | null {
  const q = new URLSearchParams(hash.replace(/^#/, '')), packed = q.get('p'), ids = q.get('w'), live = q.get('c')
  if (packed !== null) return { kind: 'project', packed }
  if (live !== null) return { kind: 'class', id: live.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 12) }
  if (ids === null) return null
  return { kind: 'plan', ...(q.get('o') !== null && { own: q.get('o')! }), plan: { title: line(q.get('t'), MAX.title), when: /^(\d{4}-\d\d-\d\d)?(T\d\d:\d\d)?$/.test(q.get('d') ?? '') ? q.get('d') ?? '' : '', where: line(q.get('at'), MAX.field), ids: [...new Set(ids.split('.'))].filter(id => known.includes(id) || isOwn(id)).slice(0, MAX.ids), ...(q.get('n') === '1' && { plain: true as const }) } }
}
