// What the meter shows. All the rules are here, so they can be tested without a page.
import { isBoard, plusPins } from '../parts/boards'
import { batch, computed, effect, signal } from '@preact/signals'
import { faults, frame, instrumentsOpen, nets, project, run } from '../app/store'
import type { Ref } from '../model/types'
import { partOf, ref, splitRef } from '../model/types'
import { PARTS } from '../parts'
import { sim } from '../sim/client'
import type { MeasureResult } from '../sim/protocol'
import { LIMITS } from '../sim/tip'
import { groundPoint, islands, partPins } from './circuit'
import { show } from './format'
import { slow } from './steady'
import { tab } from './tabs'

export type Range = 'volts' | 'amps' | 'ohms' | 'beep' | 'logic'
export const range = signal<Range>('volts')
/** Amps in place of a wire is a separate choice, because the meter then becomes part of the circuit */
export const gap = signal(false)
const known = (r: Ref | null): r is Ref => !!r && nets.value.of(r) >= 0
export const red = signal<Ref | null>(null)
const chosenBlack = signal<Ref | null>(null)
/** The meter goes into the circuit as if it were a wire, so there the black tip is never put anywhere by itself: that could be a short circuit */
const inside = computed(() => range.value === 'amps' && gap.value)
export const black = computed(() => known(chosenBlack.value) ? chosenBlack.value : inside.value ? null : groundPoint(project.value, PARTS))
/** A good first point for the red tip: a pin the code uses, or the + side of the power */
export const firstPoint = computed<Ref | null>(() => {
  const p = project.value, wired = new Set(p.wires.flatMap(w => [w.from, w.to])), all = p.parts.flatMap(x => (PARTS[x.type]?.pins ?? []).filter(q => !q.hole).map(q => ({ part: x, q, r: ref(x.id, q.id) })))
  const uno = all.filter(x => isBoard(x.part.type) && x.q.role !== 'ground'), use = [...uno.filter(x => x.q.role !== 'power'), ...all.filter(x => !isBoard(x.part.type) && x.q.id === '+' && x.q.role === 'power'), ...uno]
  return (use.find(x => wired.has(x.r)) ?? uno.find(x => isBoard(x.part.type) && x.q.id === plusPins(x.part.type)[0]))?.r ?? null
})
export const setBlack = (r: Ref | null) => { chosenBlack.value = r }
/** Amps: through this part, or null for a gap between the two tips */
export const through = signal<string | null>(null)
export const fuseBlown = signal(false)
export const FUSE = 10

/** Both ends of one wire: the meter takes the place of that wire */
const onWire = (a: Ref, b: Ref) => project.value.wires.some(w => (w.from === a && w.to === b) || (w.from === b && w.to === a))
/** Amps in place of a wire starts with free tips, unless they are already on the two ends of a wire */
export function choose(r: Range, inGap = gap.peek()) {
  batch(() => { if (r === 'amps' && inGap && !inside.peek() && !(red.peek() && black.peek() && onWire(red.peek()!, black.peek()!))) { red.value = null; chosenBlack.value = null } range.value = r; gap.value = inGap })
}
/** In place of a wire, one end is enough: the other tip goes to the other end */
export function setTip(t: 'red' | 'black', r: Ref) {
  batch(() => { if (t === 'red') red.value = r; else chosenBlack.value = r; const w = inside.peek() && !(t === 'red' ? black : red).peek() && project.peek().wires.find(w => w.from === r || w.to === r); if (w) { const other = w.from === r ? w.to : w.from; if (t === 'red') chosenBlack.value = other; else red.value = other } })
}
/** The meter is in the circuit now, between these tips */
export const ammeterIn = computed(() => inside.value && !fuseBlown.value && known(red.value) && known(black.value) && (!nets.value.joined(red.value, black.value) || onWire(red.value, black.value)))

export type Reading =
  | { is: 'value'; text: string; note: string }
  /** Nothing to show, and what to do about it */
  | { is: 'none'; text: string; note: string; todo?: 'red' | 'black' | 'run' | 'stop' | 'fuse' }
const none = (text: string, note: string, todo?: Extract<Reading, { is: 'none' }>['todo']): Reading => ({ is: 'none', text, note, todo })

const circuits = computed(() => islands(project.value, PARTS, nets.value))
/** Why there is no voltage between these points, or null if there can be one */
export function whyNoVolts(a: Ref, b: Ref, name: (t: 'red' | 'black') => string = t => `The ${t} tip`): string | null {
  const p = project.value, n = nets.value
  for (const [r, t] of [[a, 'red'], [b, 'black']] as const) {
    const pins = partPins(p, n, r); if (!pins.length) return `${name(t)} is in an empty row. No part or wire end is there.`
    if (pins.every(q => { const [id, pin] = splitRef(q); return isBoard(p.parts.find(x => x.id === id)?.type) && (frame.value?.boards?.[id] ?? frame.value)?.pins[pin]?.mode === 'input' })) return `${name(t)} is on an input pin, and nothing is joined to that pin.`
  }
  return circuits.value[n.of(a)] === circuits.value[n.of(b)] ? null : 'The two tips are in separate circuits, so there is no voltage between them.'
}

function pickFirst(): Reading | null {
  if (!known(red.value)) return none('Choose a point', 'Click Pick beside the red tip, then click a pin or hole.', 'red')
  if (!known(black.value)) return none('Choose a point', 'Click Pick beside the black tip, then click a pin or hole.', 'black')
  return null
}
const stuck = () => faults.value.some(f => f.kind === 'cannot-solve') ? none('No reading', 'Banao cannot work out this circuit. Look in Problems.') : null
const powerOn = (what: string) => run.value !== 'running' ? none('No power', `Click Run to measure ${what}.`, 'run') : null

function volts(): Reading {
  const wait = pickFirst() ?? powerOn('volts') ?? stuck(); if (wait) return wait
  const a = red.value!, b = black.value!, why = whyNoVolts(a, b); if (why) return none('Not connected', why)
  const v = slow.value?.volts, x = v?.[nets.value.of(a)], y = v?.[nets.value.of(b)]; if (x === undefined || y === undefined) return none('One moment', 'The circuit is starting.')
  return { is: 'value', text: show(x - y, 'V'), note: x - y < -0.0005 ? 'Minus means the black tip is the higher one.' : 'The push between the two tips.' }
}
function amps(): Reading {
  if (!gap.value) {
    const id = through.value; if (!id || !project.value.parts.some(p => p.id === id)) return none('Choose a part', 'Choose a part in the list to see how much electricity goes through it.')
    const wait = powerOn('amps') ?? stuck(); if (wait) return wait
    const v = slow.value?.amps[id]; return v === undefined ? none('No reading', 'Banao does not measure amps for this part.') : { is: 'value', text: show(Math.abs(v), 'A'), note: 'The flow through this part.' }
  }
  if (fuseBlown.value) return none('Fuse blown', `More than ${FUSE} A went through the meter, so its fuse melted to protect it. Find the short circuit first.`, 'fuse')
  if (!known(red.value) || !known(black.value)) return none('Choose a wire', 'Click Pick, then click the end of a wire. The meter takes the place of that wire.', known(red.value) ? 'black' : 'red')
  if (nets.value.joined(red.value!, black.value!) && !ammeterIn.value) return none('Already joined', 'The electricity would go round the meter. Put the tips on the two ends of one wire.')
  const more = powerOn('amps') ?? stuck(); if (more) return more
  const v = slow.value?.amps.meter; if (v === undefined) return none('One moment', 'The meter is going into the circuit.')
  return { is: 'value', text: show(v, 'A'), note: v < -1e-7 ? 'Minus means it flows from the black tip to the red tip.' : 'The electricity now flows through the meter.' }
}
/** The last answer about ohms, and what it was for */
export const measured = signal<{ key: string; result: MeasureResult } | null>(null)
export const JOINED = 30
/** More than this is only air */
const NO_PATH = 5e7
const ohmsKey = computed(() => (range.value === 'ohms' || range.value === 'beep') && run.value === 'stopped' && known(red.value) && known(black.value) ? `${range.value} ${red.value} ${black.value}` : '')
function ohms(): Reading {
  const beep = range.value === 'beep', wait = pickFirst(); if (wait) return wait
  if (run.value !== 'stopped') return none('Turn the power off', `${beep ? 'The beep test' : 'Ohms'} only works when the circuit is stopped. Electricity would upset the reading.`, 'stop')
  const m = measured.value; if (!m || m.key !== ohmsKey.value) return none('One moment', 'Measuring.')
  if (!m.result.ok) return none('No reading', m.result.why)
  const r = m.result.ohms, open = !(r < NO_PATH)
  if (beep) return open || r > JOINED ? { is: 'value', text: 'No beep', note: open ? 'There is no path between the two tips.' : `There is a path, but not a direct one: ${show(r, 'Ω')}.` } : { is: 'value', text: 'Beep!', note: 'The two tips are joined.' }
  return open ? { is: 'value', text: 'No path', note: 'Electricity cannot get from one tip to the other.' } : { is: 'value', text: show(r, 'Ω'), note: r <= 1 ? 'Almost nothing in the way: the two tips are joined.' : 'How much the circuit slows electricity down here.' }
}
/** The logic probe: one tip, and the ground of the circuit */
function logic(): Reading {
  if (!known(red.value)) return none('Choose a point', 'Click Pick beside the red tip, then click a pin or hole.', 'red')
  const wait = powerOn('HIGH and LOW') ?? stuck(); if (wait) return wait
  const r = red.value, ground = groundPoint(project.value, PARTS), loose = 'Nothing holds this point HIGH or LOW, so a chip would have to guess.'
  const pins = partPins(project.value, nets.value, r), alone = pins.length === 1 && !isBoard(partOf(project.value, splitRef(pins[0])[0])?.type)
  if (!pins.length) return none('Not connected', 'The tip is in an empty row. No part or wire end is there.')
  if (ground && circuits.value[nets.value.of(r)] !== circuits.value[nets.value.of(ground)]) return none('Not connected', 'This point is in a circuit of its own. Join its GND to the other GND.')
  const p = slow.value?.probe; if (!p) return none('One moment', 'The probe is going onto the point.')
  const now = show(p.volts, 'V'), low = show(p.supply * LIMITS.low, 'V'), high = show(p.supply * LIMITS.high, 'V')
  switch (p.is) {
    case 'dead': return none('No power', 'There is no voltage in this circuit to compare with. Is the supply on?')
    case 'loose': return none('Not connected', alone ? 'Nothing is joined to this pin yet. Put a wire from it to another part, then look again.' : loose)
    case 'changing': return { is: 'value', text: 'Changing', note: p.hz ? `It goes HIGH about ${often(p.hz)}.` : 'It goes HIGH and LOW again and again.' }
    case 'between': return { is: 'value', text: 'In between', note: `${now} is too much for LOW and too little for HIGH, so a chip cannot be sure. Two outputs may push against each other, or resistors share the voltage.` }
    case 'high': return { is: 'value', text: 'HIGH', note: `${now}. Here everything above ${high} is HIGH.` }
    case 'low': return { is: 'value', text: 'LOW', note: `${now}. Here everything below ${low} is LOW.` }
  }
}
/** "2 times a second", with only as many digits as can be trusted */
export const often = (hz: number) => hz < 1.05 ? hz < .95 ? `every ${+(1 / hz).toPrecision(2)} seconds` : 'once a second' : `${(+hz.toPrecision(2)).toLocaleString('en')} times a second`
export const reading = computed<Reading>(() => range.value === 'logic' ? logic() : range.value === 'volts' ? volts() : range.value === 'amps' ? amps() : ohms())
/** True while the beep test finds a direct path */
export const beeping = computed(() => range.value === 'beep' && reading.value.is === 'value' && reading.value.text === 'Beep!')

/** Where the logic probe is now */
const tipAt = computed(() => range.value === 'logic' && instrumentsOpen.value && tab.value === 'meter' && known(red.value) ? red.value : null)
/** Keeps the simulation in step with the meter. Returns how to stop. */
export function startMeter() {
  let ticket = 0, probed: Ref | null = null
  const stops = [
    effect(() => { const at = tipAt.value; if (at !== probed) sim.probe(probed = at) }),
    effect(() => { const on = ammeterIn.value; if (run.value === 'running') sim.ammeter(on ? [red.value!, black.value!] : null) }),
    effect(() => { const a = frame.value?.amps.meter; if (ammeterIn.value && run.value === 'running' && a !== undefined && Math.abs(a) > FUSE) fuseBlown.value = true }),
    effect(() => {
      const key = ohmsKey.value, p = project.value, mine = ++ticket; if (!key) return
      sim.measure(p, { kind: key.startsWith('beep') ? 'continuity' : 'ohms', a: red.value!, b: black.value! }).then(result => { if (mine === ticket) measured.value = { key, result } }, () => { if (mine === ticket) measured.value = { key, result: { ok: false, why: 'This did not work. Try again.' } } })
    }),
  ]
  return () => { ticket++; stops.forEach(f => f()); if (probed) sim.probe(null); if (ammeterIn.peek() && run.peek() === 'running') sim.ammeter(null) }
}
