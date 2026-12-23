// Reads saved blocks. They can come from any file, so only what this list of blocks knows is taken over; anything else means "these blocks cannot be read".
import { type Arg, type Def, defOf, type Saved } from './defs'
import { isPin } from './pins'

export interface Box { id: string; name: string }
export interface Workspace { blocks: { languageVersion: 0; blocks: Saved[] }; variables?: Box[] }
const DEEPEST = 150

class Strange extends Error {}
const no = (why: string): never => { throw new Strange(why) }
type Raw = Record<string, unknown>
const obj = (v: unknown): Raw => typeof v === 'object' && v !== null && !Array.isArray(v) ? v as Raw : no('not a block')
const place = (v: unknown) => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5 ? Math.round(v) : 0
const LONGEST = 500

function field(a: Arg, v: unknown, boxes: Set<string>): unknown {
  if (a.type === 'field_pin') return isPin(v) ? v : no('pin')
  if (a.type === 'field_dropdown') return a.options.some(o => o[1] === v) ? v : no('choice')
  if (a.type === 'field_number') return typeof v === 'number' && Number.isFinite(v) ? Math.min(a.max, Math.max(a.min, v)) : no('number')
  if (a.type === 'field_input') return typeof v === 'string' ? v.slice(0, LONGEST) : no('text')
  if (a.type === 'field_variable') { const id = obj(v).id; return typeof id === 'string' && boxes.has(id) ? { id } : no('variable') }
  return no('field')
}

function block(raw: unknown, boxes: Set<string>, depth: number, shadow = false): Saved {
  if (depth > DEEPEST) no('too deep')
  const first = obj(raw); let top: Saved | null = null, last: Saved | null = null
  for (let now: Raw | null = first; now;) {
    const type = now.type, def: Def = (typeof type === 'string' && defOf(type)) || no('unknown block')
    if (shadow && (!def.gives || def.args.some(a => a.type === 'field_variable'))) no('a block that cannot wait in an empty place')
    const fields: Raw = {}, inputs: NonNullable<Saved['inputs']> = {}, was = now.fields === undefined ? {} : obj(now.fields), had = now.inputs === undefined ? {} : obj(now.inputs)
    for (const a of def.args) {
      if (!('name' in a)) continue
      if (a.type.startsWith('field_')) { if (Object.hasOwn(was, a.name)) fields[a.name] = field(a, was[a.name], boxes); else if (a.type === 'field_variable') no('variable') }
      else if (Object.hasOwn(had, a.name)) {
        const c = obj(had[a.name]), here = { ...(c.shadow !== undefined && { shadow: block(c.shadow, boxes, depth + 1, true) }), ...(c.block !== undefined && { block: block(c.block, boxes, depth + 1) }) }
        if (here.block || here.shadow) inputs[a.name] = here
      }
    }
    const made: Saved = { type: def.type, ...(typeof now.id === 'string' && now.id.length <= 60 && { id: now.id }), ...(Object.keys(fields).length && { fields }), ...(Object.keys(inputs).length && { inputs }) }
    if (last) last.next = { block: made }; else top = made
    last = made
    const next: unknown = now.next === undefined ? undefined : obj(now.next).block
    if (next !== undefined && (shadow || def.gives)) no('a row where there can be none')
    now = next === undefined ? null : obj(next)
  }
  return top!
}

/** Null if these are not blocks that Banao knows */
export function readBlocks(text: string): Workspace | null {
  try {
    const all = obj(JSON.parse(text)), vars = all.variables === undefined ? [] : Array.isArray(all.variables) ? all.variables : no('variables'), seen = new Set<string>()
    const variables = vars.map((v): Box => { const { id, name } = obj(v); if (typeof id !== 'string' || typeof name !== 'string' || !name.trim() || seen.has(id)) return no('variable'); seen.add(id); return { id, name: name.slice(0, 60) } })
    const list = all.blocks === undefined ? [] : obj(all.blocks).blocks
    if (!Array.isArray(list)) return null
    const hats = new Set<string>(), blocks: Saved[] = []
    for (const raw of list) {
      const b = block(raw, seen, 0), { x, y } = obj(raw)
      if (defOf(b.type)!.hat) { if (hats.has(b.type)) return null; hats.add(b.type) }
      blocks.push({ ...b, x: place(x), y: place(y), ...(defOf(b.type)!.hat && { deletable: false }) })
    }
    // Both hats are always there
    if (!hats.has('start')) blocks.push({ type: 'start', x: 20, y: 20, deletable: false })
    if (!hats.has('forever')) blocks.push({ type: 'forever', x: 20, y: 104, deletable: false })
    return { blocks: { languageVersion: 0, blocks }, ...(variables.length && { variables }) }
  } catch { return null }
}
