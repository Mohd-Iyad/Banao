// The sizes a person gave to the panels, in pixels. They stay on this computer.
// The page's layout has the last word: it never lets a panel push the circuit off the page, whatever number stands here.
import { signal } from '@preact/signals'

export type Panel = 'lesson' | 'parts' | 'code' | 'blocks' | 'sensors' | 'tray'
/** The smallest that still works */
export const LEAST: Record<Panel, number> = { lesson: 260, parts: 150, code: 300, blocks: 420, sensors: 200, tray: 130 }
/** What always stays for the circuit: wide, high */
export const ROOM = { x: 320, y: 220 }
export type Sizes = Partial<Record<Panel, number>>

const KEY = 'banao.sizes'
export function clean(x: unknown): Sizes {
  const out: Sizes = {}; if (!x || typeof x !== 'object') return out
  for (const k of Object.keys(LEAST) as Panel[]) { const n = (x as Record<string, unknown>)[k]; if (typeof n === 'number' && Number.isFinite(n)) out[k] = Math.round(Math.max(LEAST[k], Math.min(4000, n))) }
  return out
}
/** `now`: the size at the start, `more`: how far it was dragged, `spare`: what the circuit can give away */
export const sized = (panel: Panel, now: number, more: number, spare: number) => Math.round(Math.max(LEAST[panel], Math.min(now + Math.max(0, spare), now + more)))

export const sizes = signal<Sizes>({})
/** One rule of its own, only for the boxes that use the sizes. On the whole page every change would lay out thousands of drawings again. */
let rule: CSSStyleDeclaration | null = null
function own() {
  if (!rule) { const s = new CSSStyleSheet(); s.insertRule('.work, .bay, .in-tray {}'); document.adoptedStyleSheets = [...document.adoptedStyleSheets, s]; rule = (s.cssRules[0] as CSSStyleRule).style }
  return rule
}
const show = (k: Panel, n?: number) => { const s = own(); if (n === undefined) s.removeProperty(`--own-${k}`); else s.setProperty(`--own-${k}`, `${n}px`) }
export function setSize(k: Panel, n?: number) { const next = { ...sizes.peek() }; if (n === undefined) delete next[k]; else next[k] = n; sizes.value = next; show(k, n) }
export function keepSizes() { try { localStorage.setItem(KEY, JSON.stringify(sizes.peek())) } catch { /* only until the page closes */ } }
if (typeof document !== 'undefined') { try { sizes.value = clean(JSON.parse(localStorage.getItem(KEY) ?? 'null')) } catch { /* the usual sizes */ } for (const [k, n] of Object.entries(sizes.peek())) show(k as Panel, n) }
