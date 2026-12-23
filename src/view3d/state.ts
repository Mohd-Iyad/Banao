// What each part looks like now: from the simulation while it runs, from its controls while it does not. Same rules as the wiring view.
import { controls, frame, run } from '../app/store'
import { type Part, type PropValue } from '../model/types'
import type { PartDef, PartState } from '../parts/def'

export function stateOf(part: Part, def: PartDef): PartState {
  const s: PartState = {}, now = frame.peek()?.parts[part.id], set = controls.peek()
  for (const k of def.stateKeys) s[k] = 0
  for (const c of def.controls) s[c.id] = set[`${part.id}.${c.id}`] ?? (c.kind === 'press' ? false : c.default)
  if (now) { if (run.peek() === 'running') Object.assign(s, now); else if (now.broken) s.broken = true }
  return s
}
export const propsOf = (part: Part, def: PartDef): Record<string, PropValue> => ({ ...Object.fromEntries(def.props.map(p => [p.id, p.default])), ...part.props })
export const same = (a: PartState | undefined, b: PartState) => { if (!a) return false; for (const k in b) if (a[k] !== b[k]) return false; return true }
