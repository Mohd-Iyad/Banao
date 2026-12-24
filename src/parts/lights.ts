import type { PartDef } from './def'
import type { PropValue } from '../model/types'
import { BLUE, CREAM, FROST, GLOW, INK, LEAF, METAL, PLASTIC, RED, YELLOW, type Tones } from './palette'
import { circ, glow, group, lead, path, rect, rings, scorch } from './svg'
import { num, seen, set, show, showBroken } from './live'

/** Body colours of an LED, by the colour of its light */
export const LENS: Record<string, Tones> = { red: RED, yellow: YELLOW, green: LEAF, blue: BLUE, white: FROST }
const DOME = 'M14 36v-14a11 11 0 0 1 22 0v14z'
/** An LED lying back on its legs, with its glow behind it. The lit layer is a bright copy of the dome; `flat` cuts the rim on the K side. */
const lens = (c: Tones, shine: string, flat: boolean, inside = '') => glow('p-glow', 25, 24, 25, shine) + path(DOME, c[0]) + path('M30.5 36v-14a11 11 0 0 0 -4 -10.8a11 11 0 0 1 9.5 10.8v14z', c[2]) +
  inside + group('p-lit', path(DOME, 'currentColor') + rings(25, 24, 11, '#FFFFFF', .1), `opacity="0" color="${c === FROST ? '#FFFDF4' : shine}"`) + path(DOME, null, INK) + path('M18 28v-6a7 7 0 0 1 3.6 -6', null, c[1], 2.4) +
  path(flat ? 'M14.5 36h20.5v7h-20.5a3 3 0 0 1 -3 -3v-1a3 3 0 0 1 3 -3z' : 'M14.5 36h21a3 3 0 0 1 3 3v1a3 3 0 0 1 -3 3h-21a3 3 0 0 1 -3 -3v-1a3 3 0 0 1 3 -3z', c[0], INK) +
  rect(14, 40, flat ? 20 : 22, 1.9, .6, c[2])
const colourOf = (p: Record<string, PropValue>) => String(p.color) in LENS ? String(p.color) : 'red'

export const led: PartDef = {
  type: 'led', name: 'LED', group: 'Lights', words: ['light', 'lamp', 'bulb', 'glow', 'diode'],
  help: 'A small light. It only works one way round, and it needs a resistor to protect it.',
  size: [5, 7], anchor: [2, 6.5], mount: 'legs',
  pins: [
    { id: 'A', name: 'Long leg (+)', help: 'Electricity goes in here. Connect it towards the + side.', at: [2, 6.5], role: 'passive' },
    { id: 'K', name: 'Short leg (-)', help: 'Electricity comes out here. Connect it towards GND. The rim is flat on this side.', at: [3, 6.5], role: 'passive' },
  ],
  props: [{ id: 'color', name: 'Colour', kind: 'choice', default: 'red', choices: [{ value: 'red', name: 'Red' }, { value: 'yellow', name: 'Yellow' }, { value: 'green', name: 'Green' }, { value: 'blue', name: 'Blue' }, { value: 'white', name: 'White' }] }],
  controls: [], stateKeys: ['bright', 'broken'],
  // The + leg has a bend, because it is the longer one
  draw(p) {
    const c = colourOf(p)
    return lead('M20 42v5.5l-5.5 4v4l5.5 4V65') + lead('M30 42V65') + lens(LENS[c], GLOW[c], true) + path('M16.6 39.5h5.4M19.3 36.8v5.4', null, c === 'yellow' || c === 'white' ? INK : CREAM, 1.8) + scorch(25, 26, .8)
  },
  live(g, s) { const b = s.broken ? 0 : seen(s.bright); show(g, 'p-glow', b); show(g, 'p-lit', b); showBroken(g, s) },
}

export const rgbled: PartDef = {
  type: 'rgbled', name: 'RGB LED', group: 'Lights', words: ['light', 'lamp', 'colour', 'color', 'rainbow', 'red green blue'],
  help: 'Three tiny lights in one: red, green and blue. Mix them to make any colour. Each colour needs its own resistor.',
  size: [5, 7], anchor: [1, 6.5], mount: 'legs',
  pins: [
    { id: 'R', name: 'Red leg', help: 'Controls the red light.', at: [1, 6.5], role: 'passive' },
    { id: 'K', name: 'Shared leg (longest)', help: 'All three lights share this leg. It goes to GND, or to 5V if you chose "Shared +".', at: [2, 6.5], role: 'passive' },
    { id: 'G', name: 'Green leg', help: 'Controls the green light.', at: [3, 6.5], role: 'passive' },
    { id: 'B', name: 'Blue leg', help: 'Controls the blue light.', at: [4, 6.5], role: 'passive' },
  ],
  props: [{ id: 'common', name: 'Shared leg', kind: 'choice', default: 'cathode', choices: [{ value: 'cathode', name: 'Shared - (goes to GND)' }, { value: 'anode', name: 'Shared + (goes to 5V)' }] }],
  controls: [], stateKeys: ['r', 'g', 'b', 'broken'],
  draw: () => lead('M17.5 42v4l-7.5 6V65') + lead('M22 42v3.5l-5 3v5l3 3V65') + lead('M28 42v5l2 4V65') + lead('M32.5 42v4l7.5 6V65') +
    lens(FROST, '#FFFFFF', false, circ(20.6, 30, 2.1, RED[0]) + circ(25, 30, 2.1, LEAF[0]) + circ(29.4, 30, 2.1, BLUE[0])) + scorch(25, 26, .8),
  live(g, s) {
    // A white mix gets a slightly warm glow, or it could not be seen on the cream desk
    const c = [s.r, s.g, s.b].map(v => Math.min(1, Math.max(0, num(v)))), top = s.broken ? 0 : Math.max(...c)
    if (top > 0) {
      const mix = c.map(v => 40 + 215 * Math.sqrt(v / top)), white = Math.min(...c) / top, rgb = (m: number[]) => `rgb(${m.map(Math.round).join(' ')})`
      set(g, 'p-lit', 'color', rgb(mix)); set(g, 'p-glow', 'color', rgb(mix.map((v, i) => v + ([255, 214, 110][i] - v) * white)))
    }
    show(g, 'p-glow', Math.sqrt(top)); show(g, 'p-lit', Math.sqrt(top)); showBroken(g, s)
  },
}

/** Ten bars in one body. Bar n has its + leg below and its - leg above. */
export const BAR = { n: 10, w: 6, y: 16, h: 18, x: (i: number) => 10 * i }
const bars = Array.from({ length: BAR.n }, (_, i) => i + 1)
export const ledbar: PartDef = {
  type: 'ledbar', name: 'LED bar (10 lights)', group: 'Lights', words: ['light', 'bar graph', 'bargraph', 'level', 'meter', 'ten', 'leds', 'row'],
  help: 'Ten separate LEDs in one body. Each has its own + and - leg, and each needs its own resistor.',
  size: [11, 5], anchor: [1, 4], mount: 'legs',
  pins: [
    ...bars.map(n => ({ id: `A${n}`, name: `+ leg of light ${n}`, help: `Electricity goes into light ${n} here. The corner of the body is cut off at light 1.`, at: [n, 4] as [number, number], role: 'passive' as const })),
    ...bars.map(n => ({ id: `K${n}`, name: `- leg of light ${n}`, help: `Electricity comes out of light ${n} here. Connect it towards GND.`, at: [n, 1] as [number, number], role: 'passive' as const })),
  ],
  props: [led.props[0]], controls: [], stateKeys: [...bars.map(n => `b${n}`), 'broken'],
  draw(p) {
    const c = colourOf(p), t = LENS[c]
    return bars.map(n => lead(`M${n * 10} 15V10`) + lead(`M${n * 10} 35V40`)).join('') + path('M5.5 12h99a2.5 2.5 0 0 1 2.5 2.5v21a2.5 2.5 0 0 1 -2.5 2.5h-97.5l-4 -4v-19.5a2.5 2.5 0 0 1 2.5 -2.5z', PLASTIC[0], INK) + rect(5, 13.4, 100, 1.4, .7, PLASTIC[1]) + rect(9, 35, 96, 1.8, .9, PLASTIC[2]) +
      bars.map(n => { const x = BAR.x(n) - BAR.w / 2; return rect(x, BAR.y, BAR.w, BAR.h, 1, t[2], INK, .8) + group(`p-${n}`, rect(x - 1.6, BAR.y - 1.6, BAR.w + 3.2, BAR.h + 3.2, 2, GLOW[c]).replace('/>', ' fill-opacity=".35"/>') + rect(x, BAR.y, BAR.w, BAR.h, 1, GLOW[c]) + rect(x + 1.2, BAR.y + 1.4, 1.4, BAR.h - 2.8, .7, METAL[1]), 'opacity="0"') }).join('') + scorch(55, 25, .8)
  },
  live(g, s) { for (const n of bars) show(g, `p-${n}`, seen(s[`b${n}`])); showBroken(g, s) },
}
