import type { PartDef } from './def'
import { CERAMIC, COPPER, CREAM, FROST, INK, METAL, NAVY, PLASTIC, TAN } from './palette'
import { BAND_COLOR, bandsOf } from './resistor-code'
import { lead, path, rect, scorch, stretch, text } from './svg'
import { num, showBroken } from './live'

/** A body in the middle of a straight lead. It gets smaller when the two ends are close together. `body` is centred on 0,0. */
const onLead = (length: number, width: number, body: string) =>
  lead(`M0 0H${length}`) + `<g transform="translate(${length / 2}) scale(${Math.max(.42, Math.min(1, (length - 6) / width))})">${body}${scorch(0, 0, .75)}</g>`

const RESISTOR = 'M-15 -4.4a4 4 0 0 1 4 -3.4h2.5q2 0 3 1.4h11q1 -1.4 3 -1.4h2.5a4 4 0 0 1 4 3.4v8.8a4 4 0 0 1 -4 3.4h-2.5q-2 0 -3 -1.4h-11q-1 1.4 -3 1.4h-2.5a4 4 0 0 1 -4 -3.4z'
const resistorBody = (ohms: number) => {
  const [a, b, c, d] = bandsOf(ohms).map(n => BAND_COLOR[n])
  return path(RESISTOR, TAN[0]) + rect(-14, 3, 28, 2.6, 1.2, TAN[2]) + rect(-12, -5.4, 24, 1.6, .8, TAN[1]) +
    rect(-11, -7.6, 3.6, 15.2, 0, a) + rect(-4.6, -6.3, 3.4, 12.6, 0, b) + rect(1, -6.3, 3.4, 12.6, 0, c) + rect(8.4, -7.6, 3.6, 15.2, 0, d) + path(RESISTOR, null, INK)
}
const diodeBody = rect(-11, -6, 22, 12, 2, PLASTIC[0]) + rect(-9.5, 2.8, 19, 2.2, 1, PLASTIC[2]) + rect(-9.5, -4.6, 19, 1.6, .8, PLASTIC[1]) + rect(5, -6, 4, 12, 0, METAL[0]) +
  path('M-6.5 -2.6L-1.5 0L-6.5 2.6z', CREAM) + path('M-.6 -2.8v5.6', null, CREAM, 1.3) + rect(-11, -6, 22, 12, 2, null, INK)
/** The band is bent like a Z, so that nobody takes it for a normal diode */
const zenerBody = rect(-11, -6, 22, 12, 2, CERAMIC[0]) + rect(-9.5, 2.8, 19, 2.2, 1, CERAMIC[2]) + rect(-9.5, -4.6, 19, 1.6, .8, CERAMIC[1]) + rect(5, -6, 4, 12, 0, PLASTIC[0]) +
  path('M-6.5 -2.6L-1.5 0L-6.5 2.6z', CREAM) + path('M-2.6 -3.4L-.6 -2.6V2.6L1.4 3.4', null, CREAM, 1.3) + rect(-11, -6, 22, 12, 2, null, INK)
const CERAMIC_DISC = 'M0 -12.5a8 12.5 0 0 1 0 25a8 12.5 0 0 1 0 -25z'
const ceramicBody = path(CERAMIC_DISC, CERAMIC[0]) + path('M4 -10.8a8 12.5 0 0 1 -4 23.3a9 12.5 0 0 0 4 -23.3z', CERAMIC[2]) + path('M-4.6 -3a5 8 0 0 1 2.6 -5.6', null, CERAMIC[1], 1.8) + path(CERAMIC_DISC, null, INK)
const loops = 'M-13 7L-10 -7M-8 7L-5 -7M-3 7L0 -7M2 7L5 -7M7 7L10 -7M12 7L13.5 -4'
const coilBody = rect(-16, -5, 32, 10, 2, PLASTIC[0], INK) + rect(-14, -3.6, 28, 1.6, .8, PLASTIC[1]) + path(loops, null, INK, 5) + path(loops, null, COPPER[0], 3) + path('M-10.6 -4.5l.5 -2.3M-5.6 -4.5l.5 -2.3M-.6 -4.5l.5 -2.3M4.4 -4.5l.5 -2.3M9.4 -4.5l.5 -2.3', null, COPPER[1], 1.3)
const microText = (uF: number) => uF < .001 ? `${Number((uF * 1e6).toPrecision(3))} pF` : uF < .1 ? `${Number((uF * 1000).toPrecision(3))} nF` : `${Number(uF.toPrecision(3))} µF`

export const resistor: PartDef = {
  type: 'resistor', name: 'Resistor', group: 'Basic parts', words: ['ohm', 'resistance', 'limit', 'protect', 'stripes'],
  help: 'Slows electricity down so that parts are not damaged. The coloured stripes show its value in ohms (Ω).',
  size: [7, 2], anchor: [1, 1], mount: 'stretch',
  pins: [
    { id: '1', name: 'First leg', help: 'Either leg can go either way round.', at: [1, 1], role: 'passive' },
    { id: '2', name: 'Second leg', help: 'Either leg can go either way round.', at: [6, 1], role: 'passive' },
  ],
  props: [{ id: 'ohms', name: 'Resistance', kind: 'number', default: 220, min: 1, max: 10_000_000, unit: 'Ω', choices: [100, 220, 330, 470, 1000, 2200, 4700, 10_000, 22_000, 47_000, 100_000, 220_000, 470_000, 1_000_000] }],
  controls: [], stateKeys: ['broken'],
  draw: (p, span) => stretch([1, 1], 5, span, l => onLead(l, 31, resistorBody(num(p.ohms, 220)))),
  live: showBroken,
}

export const diode: PartDef = {
  type: 'diode', name: 'Diode (1N4007)', group: 'Basic parts', words: ['one way', 'rectifier', 'flyback', '1n4007', 'protect'],
  help: 'A one-way street for electricity. It flows towards the end with the stripe, and not back.',
  size: [6, 2], anchor: [1, 1], mount: 'stretch',
  pins: [
    { id: 'A', name: 'Plain end (+)', help: 'Electricity can go in here.', at: [1, 1], role: 'passive' },
    { id: 'K', name: 'Stripe end (-)', help: 'Electricity comes out here.', at: [5, 1], role: 'passive' },
  ],
  props: [], controls: [], stateKeys: ['broken'],
  draw: (_p, span) => stretch([1, 1], 4, span, l => onLead(l, 23, diodeBody)),
  live: showBroken,
}

export const zener: PartDef = {
  type: 'zener', name: 'Zener diode', group: 'Basic parts', words: ['diode', 'voltage', 'volts', 'limit', 'protect', 'clamp', 'steady'],
  help: 'Lets electricity through backwards, but only above its own voltage. So it holds a voltage steady. It always needs a resistor.',
  size: [6, 2], anchor: [1, 1], mount: 'stretch',
  pins: [
    { id: 'A', name: 'Plain end (-)', help: 'Connect it to GND.', at: [1, 1], role: 'passive' },
    { id: 'K', name: 'Stripe end (+)', help: 'Goes towards the +, behind a resistor. The steady voltage is here.', at: [5, 1], role: 'passive' },
  ],
  props: [{ id: 'volts', name: 'Voltage', kind: 'choice', default: '5.1', choices: ['3.3', '5.1', '9.1', '12'].map(value => ({ value, name: `${value} V` })) }],
  controls: [], stateKeys: ['broken'],
  draw: (_p, span) => stretch([1, 1], 4, span, l => onLead(l, 23, zenerBody)),
  live: showBroken,
}

export const capacitor: PartDef = {
  type: 'capacitor', name: 'Capacitor (small)', group: 'Basic parts', words: ['ceramic', 'store', 'smooth', 'farad', 'filter'],
  help: 'Stores a tiny bit of electricity and gives it back quickly. It smooths out fast wobbles. Works either way round.',
  size: [4, 3], anchor: [1, 1.5], mount: 'stretch',
  pins: [
    { id: '1', name: 'First leg', help: 'Either leg can go either way round.', at: [1, 1.5], role: 'passive' },
    { id: '2', name: 'Second leg', help: 'Either leg can go either way round.', at: [3, 1.5], role: 'passive' },
  ],
  props: [{ id: 'uF', name: 'Size', kind: 'number', default: .1, min: .00001, max: 10, unit: 'µF', choices: [.001, .01, .1, 1] }],
  controls: [], stateKeys: ['broken'],
  draw: (_p, span) => stretch([1, 1.5], 2, span, l => onLead(l, 14, ceramicBody)),
  live: showBroken,
}

export const ecap: PartDef = {
  type: 'ecap', name: 'Capacitor (big, + and -)', group: 'Basic parts', words: ['electrolytic', 'polarised', 'store', 'smooth', 'farad', 'can'],
  help: 'Stores electricity like a tiny tank and lets it out again. It must be the right way round: the stripe marks the - leg.',
  size: [3, 6], anchor: [1, 5.5], mount: 'legs',
  pins: [
    { id: '+', name: 'Long leg (+)', help: 'Connect it to the + side.', at: [1, 5.5], role: 'passive' },
    { id: '-', name: 'Short leg (-)', help: 'Connect it to GND. It is on the side with the stripe.', at: [2, 5.5], role: 'passive' },
  ],
  props: [{ id: 'uF', name: 'Size', kind: 'number', default: 100, min: .1, max: 10_000, unit: 'µF', choices: [1, 10, 47, 100, 220, 470, 1000] }],
  controls: [], stateKeys: ['broken'],
  draw: p => lead('M10 40v3l-4 2.5v4l4 2.5V55') + lead('M20 40V55') + rect(2.5, 2, 25, 40, 4, NAVY[0]) + rect(20, 2.7, 6.8, 38.6, 2, FROST[0]) +
    [11, 21, 31].map(y => path(`M21.8 ${y}h3.4`, null, INK, 1.6)).join('') + rect(5, 9, 1.8, 28, .9, NAVY[1]) + rect(2.5, 36, 25, 5.3, 2, NAVY[2]) +
    path('M2.5 8v-2a4 4 0 0 1 4 -4h17a4 4 0 0 1 4 4v2z', METAL[0], INK, 1.2) + rect(2.5, 2, 25, 40, 4, null, INK) +
    text(16, 34.5, microText(num(p.uF, 100)), { size: 7.5, anchor: 'start', up: true }) + scorch(15, 22, .8),
  live: showBroken,
}

export const inductor: PartDef = {
  type: 'inductor', name: 'Inductor (coil)', group: 'Basic parts', words: ['coil', 'henry', 'magnet', 'choke', 'filter'],
  help: 'A coil of wire. It does not like sudden changes, so the electricity through it rises and falls gently.',
  size: [6, 2], anchor: [1, 1], mount: 'stretch',
  pins: [
    { id: '1', name: 'First leg', help: 'Either leg can go either way round.', at: [1, 1], role: 'passive' },
    { id: '2', name: 'Second leg', help: 'Either leg can go either way round.', at: [5, 1], role: 'passive' },
  ],
  props: [{ id: 'mH', name: 'Size', kind: 'number', default: 10, min: .001, max: 1000, unit: 'mH', choices: [.1, 1, 10, 100] }],
  controls: [], stateKeys: ['broken'],
  draw: (_p, span) => stretch([1, 1], 4, span, l => onLead(l, 33, coilBody)),
  live: showBroken,
}
