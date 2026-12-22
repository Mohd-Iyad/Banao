// Cheap changes to a finished drawing. Only attributes change, and only when the value is new.
import type { PartState } from './def'

const found = new WeakMap<SVGGElement, Map<string, Element>>()
function piece(g: SVGGElement, cls: string): Element | null {
  let m = found.get(g); if (!m) found.set(g, m = new Map())
  const old = m.get(cls); if (old && g.contains(old)) return old
  const el = g.querySelector('.' + cls); if (el) m.set(cls, el); return el
}
export function set(g: SVGGElement, cls: string, attr: string, value: string | number) {
  const el = piece(g, cls), v = typeof value === 'number' ? String(Math.round(value * 100) / 100) : value
  if (el && el.getAttribute(attr) !== v) el.setAttribute(attr, v)
}
export const num = (v: PartState[string] | undefined, otherwise = 0) => typeof v === 'number' && Number.isFinite(v) ? v : typeof v === 'boolean' ? +v : otherwise
/** 0 to 1, as the eye sees it: half the electricity still looks quite bright */
export const seen = (v: PartState[string] | undefined) => Math.sqrt(Math.min(1, Math.max(0, num(v))))
export const show = (g: SVGGElement, cls: string, amount: number) => set(g, cls, 'opacity', amount)
export const showBroken = (g: SVGGElement, s: PartState) => show(g, 'p-scorch', s.broken ? 1 : 0)
export const calm = () => typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches
