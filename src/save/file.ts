// Reading and writing .banao files. A file can come from anywhere, so nothing in it is believed until it has been checked.
import type { Defs } from '../model/geometry'
import { type CodeFile, emptyProject, LIMITS, type Part, type Project, type PropValue, type Pt, type Ref, type Rot, splitRef, type Wire, type WireColor } from '../model/types'
import { PARTS } from '../parts'
import { isBoard } from '../parts/boards'

export type FileResult =
  /** `notes`: what was left out or changed, in plain words. `unknownParts`: types this Banao does not have. */
  | { ok: true; project: Project; newer: boolean; unknownParts: string[]; notes: string[] }
  | { ok: false; why: string }

export const VERSION = 1
const MAX = { depth: 20, bends: 200, place: 10_000, title: 120, text: 20_000, props: 100, blocks: 400_000 }
const COLORS: readonly string[] = ['black', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'white'] satisfies WireColor[]

// Writing

type Json = null | boolean | number | string | Json[] | { [k: string]: Json }
const oneLine = (v: unknown): string => Array.isArray(v) ? `[${v.map(oneLine).join(', ')}]`
  : v && typeof v === 'object' ? (s => s ? `{ ${s} }` : '{}')(Object.entries(v).map(([k, x]) => `${JSON.stringify(k)}: ${oneLine(x)}`).join(', '))
  : JSON.stringify(v)
/** Two-space indent; a list or object that fits stays on one line */
function pretty(v: unknown, indent = '', open = false): string {
  const line = oneLine(v), empty = !v || typeof v !== 'object' || !Object.keys(v).length
  if (empty || (!open && line.length + indent.length <= 130)) return line
  const list = Array.isArray(v), next = indent + '  '
  const rows = list ? v.map(x => next + pretty(x, next)) : Object.entries(v).map(([k, x]) => `${next}${JSON.stringify(k)}: ${pretty(x, next, indent === '' && Array.isArray(x))}`)
  return `${list ? '[' : '{'}\n${rows.join(',\n')}\n${indent}${list ? ']' : '}'}`
}

/** The named fields first and in this order, then any others by name. Fields that are not set are left out. */
function ordered(o: object, first: string[]): Record<string, unknown> {
  const from = o as Record<string, unknown>, rest = Object.keys(from).filter(k => !first.includes(k)).sort()
  return Object.fromEntries([...first, ...rest].filter(k => from[k] !== undefined).map(k => [k, from[k]]))
}

export function toFile(p: Project): string {
  return pretty({
    format: 'banao', formatVersion: VERSION, meta: ordered(p.meta, ['title', 'author', 'notes', 'goal']),
    parts: p.parts.map(part => ordered({ ...part, leads: part.leads && ordered(part.leads, []), props: part.props && ordered(part.props, []) }, ['id', 'type', 'at', 'rot', 'leads', 'props'])),
    wires: p.wires.map(w => ordered(w, ['id', 'from', 'to', 'color', 'bends'])),
    code: p.code.map(c => ordered(c, ['name', 'board', 'text', 'other'])), view: ordered(p.view, ['mode', 'center', 'zoom']), ...(p.blocks && { blocks: p.blocks }),
  }, '', true) + '\n'
}

// Reading

type Raw = Record<string, unknown>
class Refused extends Error {}
const refuse = (why: string): never => { throw new Refused(why) }
const isObject = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v)
const isNumber = (v: unknown, most = MAX.place): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) <= most
const isPt = (v: unknown): v is Pt => Array.isArray(v) && v.length === 2 && isNumber(v[0]) && isNumber(v[1])
const count = (n: number) => n.toLocaleString('en')
/** Names every JavaScript object already has. Looking one up in a table would find something that is not a part. */
const builtIn = (name: string) => name in Object.prototype || name === 'prototype'
const ID = /^[A-Za-z0-9_-]{1,40}$/, PIN = /^[A-Za-z0-9_.+-]{1,40}$/
const isPin = (s: string) => PIN.test(s) && !builtIn(s)

/** One table entry per old version: the change that brings a file from that version to the next */
export type Upgrades = Record<number, (file: Raw) => Raw>
const upgrades: Upgrades = {}
export function bringUp(file: Raw, to = VERSION, table = upgrades): Raw {
  for (let v = file.formatVersion as number; v < to; v++) file = { ...table[v](file), formatVersion: v + 1 }
  return file
}

/** How many lists and objects are inside each other, found without building anything */
function depthOf(text: string): number {
  let depth = 0, most = 0, quoted = false
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i)
    if (quoted) { if (c === 92) i++; else if (c === 34) quoted = false }
    else if (c === 34) quoted = true
    else if (c === 91 || c === 123) most = Math.max(most, ++depth)
    else if (c === 93 || c === 125) depth--
  }
  return most
}
function noTricks(v: unknown): void {
  if (!v || typeof v !== 'object') return
  for (const [k, x] of Object.entries(v)) {
    if (!Array.isArray(v) && ['__proto__', 'constructor', 'prototype'].includes(k)) refuse(`This file has a setting called "${k}". Banao never writes that, so the file was not opened.`)
    noTricks(x)
  }
}

// Hidden characters: controls, marks that make text run backwards, and halves of an emoji
const HIDDEN = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F\u202A-\u202E\u2066-\u2069\uD800-\uDFFF]/gu

class Reader {
  notes: string[] = []
  constructor(private defs: Defs) {}
  note(text: string) { if (!this.notes.includes(text)) this.notes.push(text) }

  text(v: unknown, where: string, most: number, line = false): string {
    if (v === undefined) return ''
    if (typeof v !== 'string') return refuse(`The ${where} should be text, but it is something else.`)
    const plain = v.replace(/\r\n?/g, '\n'), out = plain.replace(HIDDEN, '').replace(line ? /[\n\t]/g : /$^/, '')
    if (out !== plain) this.note(`Some hidden characters were taken out of the ${where}.`)
    if (out.length <= most) return out
    this.note(`The ${where} was too long, so only the start was kept.`)
    return out.slice(0, most).replace(HIDDEN, '')
  }
  def(type: string) { return Object.hasOwn(this.defs, type) ? this.defs[type] : undefined }

  /** What to call a thing in a message: "Part 3 (r1)" */
  id(raw: unknown, name: string, used: Set<string>): [id: string, called: string] {
    if (!isObject(raw)) return refuse(`${name} is damaged: it is not a description of anything.`)
    const id = raw.id
    if (id === undefined || id === '') return refuse(`${name} has no id.`)
    if (typeof id !== 'string' || !ID.test(id)) return refuse(`${name} has an id that cannot be used. Ids may only have letters, numbers, - and _, and at most 40 of them.`)
    if (builtIn(id)) refuse(`${name} cannot be called "${id}".`)
    if (used.has(id)) refuse(`${name} is called "${id}", but something else already has that id.`)
    used.add(id)
    return [id, `${name} (${id})`]
  }

  /** Everything in an unknown part is kept, except text that could be mistaken for page code */
  keep(v: unknown, called: string): Json {
    if (typeof v === 'string') return this.text(v, `settings of ${called}`, MAX.text)
    if (typeof v === 'number') return Number.isFinite(v) ? v : refuse(`${called} has a number that is too large.`)
    if (Array.isArray(v)) return v.map(x => this.keep(x, called))
    return isObject(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.keep(x, called)])) : v as Json
  }

  props(raw: unknown, type: string, called: string): Record<string, PropValue> {
    if (!isObject(raw)) return refuse(`${called} has settings that cannot be read.`)
    const out: Record<string, PropValue> = {}, known = this.def(type)?.props
    if (Object.keys(raw).length > MAX.props) refuse(`${called} has too many settings.`)
    for (const [key, v] of Object.entries(raw)) {
      const p = known?.find(x => x.id === key)
      if (!ID.test(key) || builtIn(key)) { this.note(`${called}: a setting with a strange name was left out.`); continue }
      if (p?.kind === 'number') {
        if (typeof v !== 'number' || !Number.isFinite(v)) return refuse(`${called}: ${p.name} should be a number (${p.id}).`)
        out[key] = Math.min(p.max, Math.max(p.min, v))
        if (out[key] !== v) this.note(`${called}: ${p.name} was changed to ${out[key]} ${p.unit}, because ${v} is not possible.`)
      } else if (p?.kind === 'choice') {
        out[key] = p.choices.some(c => c.value === v) ? v as string : p.default
        if (out[key] !== v) this.note(`${called}: ${p.name} was changed to ${p.default}, because the file asks for one we do not have.`)
      } else if (typeof v === 'boolean' || (typeof v === 'number' && Number.isFinite(v))) out[key] = v
      else if (typeof v === 'string' && v.length <= 200 && !/[<>&"'`]/.test(v) && !v.match(HIDDEN)) out[key] = v
      else this.note(`${called}: the setting "${key}" was left out because it cannot be used.`)
    }
    return out
  }

  part(raw: Raw, i: number, used: Set<string>): Part {
    const [id, called] = this.id(raw, `Part ${i + 1}`, used), { type, at, rot, leads, props } = raw
    if (type === undefined || type === '') refuse(`${called} has no type.`)
    if (typeof type !== 'string' || !ID.test(type)) return refuse(`${called} has a type that cannot be used.`)
    if (builtIn(type)) refuse(`${called} cannot have the type "${type}".`)
    if (at !== undefined && !isPt(at)) refuse(`${called} has a position that makes no sense. It should be two numbers.`)
    if (rot !== undefined && ![0, 90, 180, 270].includes(rot as number)) refuse(`${called} is turned in a way that is not possible. Parts turn by 0, 90, 180 or 270.`)
    if (leads !== undefined && (!isObject(leads) || Object.keys(leads).length > MAX.props)) refuse(`${called} has legs that cannot be read.`)
    const extra = this.def(type) ? {} : this.keep(Object.fromEntries(Object.entries(raw).filter(([k]) => !['id', 'type', 'at', 'rot', 'leads', 'props'].includes(k))), called) as object
    return { id, type, ...(at !== undefined && { at: at as Pt }), ...(rot !== undefined && { rot: rot as Rot }), ...(leads !== undefined && { leads: leads as Record<string, Ref> }),
      ...(props !== undefined && { props: this.props(props, type, called) }), ...extra }
  }

  /** Drops legs that go nowhere and refuses two legs in one hole. Runs when every part is known. */
  plug(parts: Part[]) {
    const byId = new Map(parts.map(p => [p.id, p])), taken = new Map<Ref, string>()
    parts.forEach((part, i) => {
      const def = this.def(part.type), called = `Part ${i + 1} (${part.id})`
      if (part.leads) {
        const good: Record<string, Ref> = {}
        for (const [pin, hole] of Object.entries(part.leads)) {
          const [on, name] = typeof hole === 'string' ? splitRef(hole) : ['', ''], under = byId.get(on), underDef = under && this.def(under.type)
          const real = under && under !== part && isPin(pin) && isPin(name) && def?.mount !== 'base' && (!def || def.pins.some(p => p.id === pin)) && (!underDef || underDef.pins.some(p => p.id === name && p.hole))
          if (!real) { this.note(`${called}: a leg went into a hole that does not exist, so that leg is loose now.`); continue }
          if (taken.has(hole)) refuse(`Two legs are in the same hole, ${hole}: one of ${taken.get(hole)} and one of ${part.id}. A hole only has room for one.`)
          taken.set(hole, part.id); good[pin] = hole
        }
        if (Object.keys(good).length || !Object.keys(part.leads).length) part.leads = good
        else delete part.leads
      }
      if (!part.at && !Object.keys(part.leads ?? {}).length) part.at = i === 0 ? [0, 0] : [i * 3, -6]
    })
  }

  wire(raw: Raw, i: number, used: Set<string>, parts: Map<string, Part>): Wire | null {
    const [id, called] = this.id(raw, `Wire ${i + 1}`, used), { from, to, color = 'black', bends = [] } = raw
    if (typeof from !== 'string' || typeof to !== 'string') return refuse(`${called} does not say where it starts and ends.`)
    if (!Array.isArray(bends) || bends.length > MAX.bends || !bends.every(isPt)) return refuse(`${called} has a bend that makes no sense.`)
    const real = (r: Ref) => { const [on, pin] = splitRef(r), part = parts.get(on), def = part && this.def(part.type); return part && isPin(pin) && (!def || def.pins.some(p => p.id === pin)) }
    if (from === to || !real(from) || !real(to)) { this.note(`${called} went to a place that does not exist, so it was left out.`); return null }
    if (!COLORS.includes(color as string)) this.note(`${called} has a colour we do not have, so it is black now.`)
    return { id, from, to, color: COLORS.includes(color as string) ? color as WireColor : 'black', bends: bends.map(([x, y]: Pt) => [x, y]) }
  }

  code(raw: unknown, i: number, names: Set<string>, boards: Set<string>): CodeFile {
    const called = `Code file ${i + 1}`
    if (!isObject(raw) || typeof raw.name !== 'string' || typeof raw.text !== 'string') return refuse(`${called} needs a name and some text.`)
    const name = raw.name.replace(/[^\p{L}\p{M}\p{N}_ .-]/gu, '_').replace(/^[. ]+/, '').slice(0, 60) || `code-${i + 1}.ino`
    if (name !== raw.name) this.note(`${called} had a name that cannot be used, so it is called ${name} now.`)
    if (names.has(name)) refuse(`${called} has the same name as another one, ${name}.`)
    names.add(name)
    const text = this.text(raw.text, 'code', LIMITS.bytes), board = raw.board, other = typeof raw.other === 'string' && { other: this.text(raw.other, 'code', LIMITS.bytes) }
    if (typeof board !== 'string' || !boards.delete(board)) return { name, text, ...other }
    return { name, text, board, ...other }
  }

  list(v: unknown, what: string, most: number): Raw[] {
    if (!Array.isArray(v)) return refuse(`This file has no list of ${what}, so it cannot be opened.`)
    if (v.length > most) refuse(`This file has ${count(v.length)} ${what}. Banao can open at most ${count(most)}.`)
    return v
  }

  project(raw: Raw): Project {
    const fresh = emptyProject(), meta = raw.meta === undefined ? {} : isObject(raw.meta) ? raw.meta : refuse('The title and notes of this file cannot be read.')
    const used = new Set<string>(), names = new Set<string>()
    const title = meta.title === undefined ? fresh.meta.title : this.text(meta.title, 'title', MAX.title, true)
    const parts = this.list(raw.parts, 'parts', LIMITS.parts).map((p, i) => this.part(p, i, used)); this.plug(parts)
    const byId = new Map(parts.map(p => [p.id, p])), boards = new Set(parts.filter(p => isBoard(p.type)).map(p => p.id))
    const wires = this.list(raw.wires ?? [], 'wires', LIMITS.wires).map((w, i) => this.wire(w, i, used, byId)).filter(w => w !== null)
    const code = raw.code === undefined ? fresh.code : this.list(raw.code, 'code files', LIMITS.files).map((c, i) => this.code(c, i, names, boards))
    return {
      format: 'banao', formatVersion: VERSION,
      meta: { title, author: this.text(meta.author, 'author', MAX.title, true), notes: this.text(meta.notes, 'notes', MAX.text), ...(meta.goal !== undefined && { goal: this.text(meta.goal, 'goal', MAX.text) }) },
      parts, wires, code, view: this.view(raw.view, fresh.view), ...(typeof raw.blocks === 'string' && raw.blocks.length <= MAX.blocks && { blocks: raw.blocks }),
    }
  }
  view(raw: unknown, fresh: Project['view']): Project['view'] {
    if (raw === undefined) return fresh
    if (isObject(raw) && (raw.mode === '2d' || raw.mode === '3d') && isPt(raw.center) && isNumber(raw.zoom, 100) && raw.zoom >= 0.01) return { mode: raw.mode, center: [raw.center[0], raw.center[1]], zoom: raw.zoom }
    this.note('The saved view made no sense, so you see the normal view.')
    return fresh
  }
}

export const TOO_BIG = 'This file is too big. Banao can open files of up to 2 MB.'

function parse(text: string): Raw {
  if (text.length > LIMITS.bytes || new TextEncoder().encode(text).length > LIMITS.bytes) refuse(TOO_BIG)
  const body = text.replace(/^\uFEFF/, '').trim()
  if (!body) refuse('This file is empty.')
  if (depthOf(body) > MAX.depth) refuse('This file has too many things inside each other, so it was not opened.')
  let raw: unknown
  try { raw = JSON.parse(body) } catch { refuse(/^\{\s*"/.test(body) && body.includes('"banao"') ? 'This file is damaged or was cut short. Ask for a new copy of it.' : 'This is not a Banao project. Project files end in .banao.') }
  if (!isObject(raw) || raw.format !== 'banao') return refuse('This is not a Banao project. Project files end in .banao.')
  return raw
}

export function fromFile(text: string, defs: Defs = PARTS): FileResult {
  let newer = false
  try {
    const raw = parse(text), version = raw.formatVersion
    if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) return refuse('This file does not say which version of Banao made it, so it cannot be opened.')
    newer = version > VERSION
    noTricks(raw)
    const reader = new Reader(defs), project = reader.project(bringUp(raw))
    const unknownParts = [...new Set(project.parts.map(p => p.type).filter(t => !reader.def(t)))]
    return { ok: true, project, newer, unknownParts, notes: reader.notes }
  } catch (e) {
    const why = e instanceof Refused ? e.message : 'This file is damaged, so it cannot be opened.'
    return { ok: false, why: newer ? `This file was made with a newer Banao, and this one cannot read it. ${why}` : why }
  }
}
