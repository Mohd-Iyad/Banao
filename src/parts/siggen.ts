import type { PartDef } from './def'
import { BREAD, INK, METAL, NAVY, PLASTIC, RED, SOCKET, WIRE, YELLOW } from './palette'
import { cable, circ, lamp, path, rect, scorch, text } from './svg'
import { digits } from './digits'
import { num, set, show, showBroken } from './live'

export const SHAPES = ['Sine', 'Square', 'Triangle']
/** Its resistance inside, the volts it can reach above and below 0 V, and the fastest wave. Faster waves would need so many steps that the simulation falls behind real time. */
export const SIGGEN = { ohms: 50, top: 10, most: 10_000 }

/** One wave from 0 to 1, between -1 and 1. All of them start in the middle, going up. */
export const wave = (shape: number, x: number): number => {
  const p = x - Math.floor(x)
  return shape === 1 ? p < .5 ? 1 : -1 : shape === 2 ? p < .25 ? 4 * p : p < .75 ? 2 - 4 * p : 4 * p - 4 : Math.sin(2 * Math.PI * p)
}
/** The little picture on its screen: two waves, with flat tops when they are cut off */
export function picture(shape: number, cut: boolean, x = 24, y = 82, w = 92, h = 13): string {
  if (shape === 1) return `M${x} ${y}v${-h}h${w / 4}v${2 * h}h${w / 4}v${-2 * h}h${w / 4}v${2 * h}h${w / 4}v${-h}`
  const flat = (v: number) => cut ? Math.max(-.62, Math.min(.62, v)) : v, n = shape === 2 && !cut ? 8 : 48
  return Array.from({ length: n + 1 }, (_, i) => `${i ? 'L' : 'M'}${(x + w * i / n).toFixed(1)} ${(y - h * flat(wave(shape, i === n ? 0 : 2 * i / n))).toFixed(1)}`).join('')
}
/** Digits stand at the right, so the ones stay in place */
export const hertz = (hz: number) => { const s = String(Math.round(hz)); return digits(s, 24 + (5 - s.length) * 17.55, 24, 21) }

const knob = (x: number, y: number) => circ(x, y, 14, NAVY[2], INK) + circ(x, y, 10.5, NAVY[0], INK, 1.1) + path(`M${x - 6} ${y - 2}a6.5 6.5 0 0 1 4 -4.2`, null, NAVY[1], 1.8) + circ(x + 4.5, y + 4, 2.2, NAVY[2])
const terminal = (x: number, c: string) => circ(x, 130, 10.5, METAL[0], INK) + circ(x, 130, 7.5, c, INK, 1.2) + circ(x, 130, 2.8, SOCKET)
const LINE = YELLOW[0], GREEN = '#A8F5C4'

export const siggen: PartDef = {
  type: 'siggen', name: 'Signal generator', group: 'Power', words: ['function generator', 'wave', 'sine', 'square', 'triangle', 'frequency', 'hertz', 'signal', 'audio'],
  help: 'Makes a voltage that goes up and down again and again. You choose how fast, how high and which shape.',
  size: [22, 19], anchor: [0, 0], mount: 'base',
  pins: [
    { id: '-', name: 'Black clip', help: 'The other side of the signal. Join it to GND on your board.', at: [14, 18], role: 'ground' },
    { id: '+', name: 'Red clip', help: 'The signal comes out here.', at: [18, 18], role: 'signal' },
  ],
  props: [],
  controls: [
    { id: 'shape', name: 'Shape', kind: 'slider', default: 0, min: 0, max: 2, step: 1, unit: '', low: 'Sine', high: 'Triangle', names: SHAPES },
    { id: 'hz', name: 'Frequency', kind: 'slider', default: 1000, min: 1, max: SIGGEN.most, step: 1, unit: 'Hz', low: '1 Hz', high: `${SIGGEN.most} Hz`, log: true },
    { id: 'height', name: 'Height', kind: 'slider', default: 4, min: 0, max: 20, step: .1, unit: 'V', low: '0 V', high: '20 V' },
    { id: 'middle', name: 'Middle', kind: 'slider', default: 2.5, min: -10, max: 10, step: .1, unit: 'V', low: '-10 V', high: '10 V' },
    { id: 'on', name: 'Output', kind: 'switch', default: false, on: 'On', off: 'Off' },
  ],
  stateKeys: ['on', 'shape', 'hz', 'height', 'middle', 'cut', 'broken'],
  draw: () => cable('M140 130V166', WIRE.black, 'M140 166V180') + cable('M180 130V166', WIRE.red, 'M180 166V180') +
    rect(24, 148, 26, 8, 2, PLASTIC[0], INK) + rect(100, 148, 26, 8, 2, PLASTIC[0], INK) + rect(3, 4, 214, 148, 8, BREAD[0], INK) + rect(4.5, 143, 211, 7.5, 4, BREAD[2]) + rect(11, 6, 198, 1.8, .9, BREAD[1]) +
    rect(12, 14, 116, 92, 5, PLASTIC[0], INK) + rect(16, 18, 108, 84, 3, SOCKET) +
    `<path class="p-hz" d="${hertz(1000)}" fill="none" stroke="${GREEN}" stroke-width="2.8" stroke-linecap="round"/>` + text(116, 58, 'Hz', { size: 11, fill: GREEN, anchor: 'end' }) +
    `<path class="p-wave" d="${picture(0, false)}" fill="none" stroke="${LINE}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/>` +
    knob(152, 28) + knob(192, 28) + knob(152, 74) + knob(192, 74) + text(152, 53, 'Speed', { size: 10, fill: INK }) + text(192, 53, 'Height', { size: 10, fill: INK }) + text(152, 99, 'Shape', { size: 10, fill: INK }) + text(192, 99, 'Middle', { size: 10, fill: INK }) +
    rect(16, 116, 30, 20, 5, METAL[0], INK) + rect(18, 131, 26, 3.5, 1.7, METAL[2]) + path('M27.2 122.5a5.2 5.2 0 1 0 7.6 0M31 120v5', null, INK, 1.7) +
    lamp('p-output', 52, 115, 12, 7, '#7FA08F', '#A8F5C4', '#5BE38F') + text(68, 122, 'Output', { size: 10, fill: INK, anchor: 'start' }) + lamp('p-cut', 52, 130, 12, 7, YELLOW[2], YELLOW[1], '#FFC53D') + text(68, 137, 'Too high', { size: 10, fill: INK, anchor: 'start' }) +
    terminal(140, PLASTIC[1]) + terminal(180, RED[0]) + path('M121 130h6M194 130h6M197 127v6', null, INK, 2) + scorch(205, 114, 1.4),
  live(g, s) {
    set(g, 'p-hz', 'd', hertz(num(s.hz, 1000))); set(g, 'p-wave', 'd', picture(num(s.shape), !!s.cut)); show(g, 'p-wave', s.on ? 1 : .4)
    show(g, 'p-output', s.on ? 1 : 0); show(g, 'p-cut', s.cut ? 1 : 0); showBroken(g, s)
  },
  grab: [{ control: 'hz', at: [15.2, 2.8], r: 1.4, turn: [-135, 135] }, { control: 'height', at: [19.2, 2.8], r: 1.4, turn: [-135, 135] }, { control: 'shape', at: [15.2, 7.4], r: 1.4, turn: [-60, 60] }, { control: 'middle', at: [19.2, 7.4], r: 1.4, turn: [-135, 135] }, { control: 'on', at: [3.1, 12.6], r: 1.5 }],
}
