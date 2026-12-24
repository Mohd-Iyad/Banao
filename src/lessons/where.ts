// What a student sees at a hole: the leg that is plugged in there, not only the number of the hole
import { type Part, type Project, type Ref, splitRef } from '../model/types'
import { PARTS } from '../parts'

/** Holes that are joined inside the breadboard: five above each other, or a whole long row */
const strip = (r: Ref) => { const [id, pin] = splitRef(r), m = /^([a-j])(\d+)$/.exec(pin); return m ? `${id} ${m[1] < 'f' ? 'low' : 'high'} ${m[2]}` : /^[tb][pn]\d+$/.test(pin) ? `${id} ${pin.slice(0, 2)}` : '' }
const SHORT: Record<string, string> = { resistor: 'resistor', potentiometer: 'knob', button: 'button', led: 'LED', rgbled: 'LED', mosfet: 'MOSFET' }
const named = (p: Part) => {
  const color = String(p.props?.color ?? ''), name = SHORT[p.type] ?? PARTS[p.type].name.split(/[,(]/)[0].trim()
  return p.type === 'led' && color ? `${color} LED` : /^[A-Z][a-z]/.test(name) ? name[0].toLowerCase() + name.slice(1) : name
}
const legs = (p: Project, at: string) => p.parts.flatMap(x => Object.entries(x.leads ?? {}).filter(([, h]) => strip(h) === at).map(([pin]) => ({ x, pin })))

/** "green LED, short leg", "resistor of the red LED", "long + row". Null for an empty place. */
export function whatIsAt(p: Project, r: Ref): string | null {
  const at = strip(r); if (!at) return null
  if (/ [tb][pn]$/.test(at)) return `long ${at.endsWith('p') ? '+' : '-'} row`
  const here = legs(p, at), main = here.find(({ x }) => x.type !== 'resistor')
  if (main) return `${named(main.x)}, ${PARTS[main.x.type].pins.find(q => q.id === main.pin)!.name.replace(/\s*\(.*\)$/, '').replace(/, (top|bottom) leg$/, '').replace(/^[A-Z](?=[a-z])/, c => c.toLowerCase())}`
  const first = here[0]; if (!first) return null
  // A resistor is there for the part at its other end
  const other = Object.entries(first.x.leads ?? {}).find(([pin]) => pin !== first.pin)?.[1], next = other && legs(p, strip(other)).find(({ x }) => x.type !== 'resistor')
  return next ? `resistor of the ${named(next.x)}` : 'resistor'
}
