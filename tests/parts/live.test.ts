import { expect, test } from 'vitest'
import { PARTS } from '../../src/parts'
import type { PartState } from '../../src/parts/def'
import { digits } from '../../src/parts/digits'

/** Stands in for a drawn part: remembers the attributes of every named piece and has nothing else to change */
function drawn(type: string) {
  const def = PARTS[type], pieces = new Map<string, Map<string, string>>()
  for (const m of def.draw({}).matchAll(/class="([^"]+)"/g)) pieces.set(m[1], new Map())
  const els = new Map([...pieces].map(([c, a]) => [c, { getAttribute: (n: string) => a.get(n) ?? null, setAttribute: (n: string, v: string) => void a.set(n, v) }]))
  const g = { querySelector: (s: string) => els.get(s.slice(1)) ?? null, contains: () => true } as unknown as SVGGElement
  return { live: (s: PartState) => def.live!(g, s, {}), get: (cls: string, attr = 'opacity') => pieces.get(cls)!.get(attr) }
}

test('an LED looks as bright as the eye would see it, and goes dark when it is damaged', () => {
  const d = drawn('led')
  d.live({ bright: .25 }); expect(d.get('p-glow')).toBe('0.5'); expect(d.get('p-scorch')).toBe('0')
  d.live({ bright: 1, broken: true }); expect(d.get('p-glow')).toBe('0'); expect(d.get('p-scorch')).toBe('1')
})

test('controls and moving pieces follow the state', () => {
  const pot = drawn('potentiometer'); pot.live({ turn: 0 }); expect(pot.get('p-knob', 'transform')).toBe('rotate(-135 40 35)'); pot.live({ turn: 1 }); expect(pot.get('p-knob', 'transform')).toBe('rotate(135 40 35)')
  const servo = drawn('servo'); servo.live({ angle: 180 }); expect(servo.get('p-horn', 'transform')).toBe('rotate(-90 136 50)')
  const button = drawn('button'); button.live({ down: true }); expect(button.get('p-pressed')).toBe('1')
  const relay = drawn('relay'); relay.live({ on: true }); expect(relay.get('p-arm', 'transform')).toBe('rotate(-19 74 56)')
  const uno = drawn('uno'); uno.live({ on: true, L: 1, TX: 0, RX: false }); expect(['p-ON', 'p-L', 'p-TX', 'p-RX'].map(c => uno.get(c))).toEqual(['1', '1', '0', '0'])
  const supply = drawn('supply'); supply.live({ volts: 12.34, amps: .5, limiting: true }); expect(supply.get('p-volts', 'd')).toBe(digits('12.34', 24, 24, 21)); expect(supply.get('p-limit')).toBe('1')
})

test('missing or damaged numbers never reach the drawing', () => {
  for (const type of Object.keys(PARTS).filter(t => PARTS[t].live)) for (const v of [undefined, NaN, Infinity, 'x']) {
    const d = drawn(type); d.live(Object.fromEntries(PARTS[type].stateKeys.map(k => [k, v])) as PartState)
    for (const c of ['p-glow', 'p-lit', 'p-knob', 'p-horn', 'p-fan', 'p-volts', 'p-sound']) for (const a of ['opacity', 'transform', 'd', 'color']) { let got; try { got = d.get(c, a) } catch { continue } expect(got ?? '').not.toMatch(/NaN|Infinity|undefined/) }
  }
})
