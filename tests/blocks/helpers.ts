import type { BoardType } from '../../src/compiler/boards'
import type { Workspace } from '../../src/blocks/clean'
import { type Arg, type Def, defOf, DEFS, fresh, type Saved } from '../../src/blocks/defs'

export const VARS = [{ id: 'v1', name: 'count' }, { id: 'v2', name: 'My Score!' }]
/** A new block, with the variable of a block that needs one */
export function make(type: string, board: BoardType = 'uno', fields: Record<string, unknown> = {}, inputs: Record<string, Saved> = {}): Saved {
  const b = fresh(type, board, { fields, inputs })
  if (defOf(type)!.args.some(a => a.type === 'field_variable') && !b.fields!.VAR) b.fields!.VAR = { id: 'v1' }
  return b
}
export const num = (NUM: number) => make('number', 'uno', { NUM })
export const row = (all: Saved[]): Saved | undefined => all.reduceRight<Saved | undefined>((next, b) => next ? { ...b, next: { block: next } } : b, undefined)
let n = 0
const named = (b: Saved): Saved => ({ ...b, id: b.id ?? `b${n++}`, ...(b.inputs && { inputs: Object.fromEntries(Object.entries(b.inputs).map(([k, v]) => [k, { ...(v.shadow && { shadow: named(v.shadow) }), ...(v.block && { block: named(v.block) }) }])) }), ...(b.next && { next: { block: named(b.next.block) } }) })
export function sketch(loop: Saved[], start: Saved[] = [], variables = VARS): Workspace {
  const hat = (type: string, list: Saved[]): Saved => { const r = row(list); return named({ type, id: type, x: 0, y: 0, deletable: false, ...(r && { next: { block: r } }) }) }
  return { blocks: { languageVersion: 0, blocks: [hat('start', start), hat('forever', loop)] }, variables }
}
export const inside = (type: string, name: string, list: Saved[], more: Record<string, Saved> = {}, fields = {}): Saved => make(type, 'uno', fields, { ...more, [name]: row(list)! })
export const STEPS = DEFS.filter(d => !d.gives && !d.hat), VALUES = DEFS.filter(d => d.gives)
type Place = Extract<Arg, { type: 'input_value' }>
export const places = (d: Def) => d.args.filter((a): a is Place => a.type === 'input_value')
/** Would Blockly let this value into this place? */
export const goes = (value: Def, a: Place) => !a.check || value.gives!.some(g => a.check!.includes(g))
