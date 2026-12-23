// Picking points on the circuit. The editor uses the first two signals:
// - while `probing` is set, the next click on a pin or hole calls done(ref) instead of starting a wire. Works while running too.
// - `probes` are the coloured tips to draw on pins right now.
import { computed, effect, signal } from '@preact/signals'
import { instrumentsOpen, nets, project } from '../app/store'
import type { Ref } from '../model/types'
import { ammeterIn, black, range, red } from './meter'
import { scope } from '../app/store'
import { tab } from './tabs'

export type Tip = 'red' | 'black' | 'a' | 'b' | 'ground'
export interface Probe { want: Tip; ref: Ref; /** Fill colour */ color: string; /** Short text to draw beside or in the tip */ label: string }
export const TIPS: Record<Tip, { name: string; color: string; label: string }> = {
  red: { name: 'Red tip', color: 'var(--w-red)', label: '+' }, black: { name: 'Black tip', color: 'var(--w-black)', label: '-' },
  a: { name: 'Channel A', color: 'var(--w-yellow)', label: 'A' }, b: { name: 'Channel B', color: 'var(--w-blue)', label: 'B' }, ground: { name: 'Ground clip', color: 'var(--w-black)', label: 'GND' },
}

export const probing = signal<{ want: Tip; done(ref: Ref): void } | null>(null)
export function pick(want: Tip, use: (ref: Ref) => void) {
  probing.value = probing.peek()?.want === want ? null : { want, done(ref) { probing.value = null; use(ref) } }
}
export const stopPicking = () => { probing.value = null }

export const probes = computed<Probe[]>(() => {
  const open = instrumentsOpen.value, on = (want: Tip, ref: Ref | null): Probe[] => ref && nets.value.of(ref) >= 0 ? [{ want, ref, color: TIPS[want].color, label: TIPS[want].label }] : []
  const meter = open && tab.value === 'meter' && !(range.value === 'amps' && !ammeterIn.value) || ammeterIn.value
  return [...(meter ? [...on('red', red.value), ...on('black', black.value)] : []), ...(open && tab.value === 'scope' ? [...on('a', scope.value.a), ...on('b', scope.value.b), ...on('ground', scope.value.ground)] : [])]
})
/** A different circuit or a closed tray ends the picking */
export const watchPicking = () => effect(() => { project.value; if (!instrumentsOpen.value) stopPicking() })
