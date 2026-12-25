// The slide potentiometer, eight switches in one part, a bar of ten LEDs, the screen with four lines and the ring of lights
import type { PartDef, PinDef } from './def'
import { BLUE, COPPER, CREAM, FROST, GLOW, GREEN, INK, LEAF, METAL, NAVY, PLASTIC, RED, type Tones, YELLOW } from './palette'
import { circ, group, headerSide, lead, mountHole, path, pcb, rect, rings, scorch, text } from './svg'
import { num, seen, set, show, showBroken } from './live'
import { lcd1602, lcdText } from './displays'
import { DOT, LETTER } from './letters'
import { potentiometer } from './inputs'
import { neopixel, pixel } from './more-lights'

/** How far the handle goes, in drawing units */
export const SLIDE = 74
export const slidepot: PartDef = {
  ...potentiometer, type: 'slidepot', name: 'Slide potentiometer', words: ['slider', 'fader', 'volume', 'mixer', 'pot', 'variable resistor', 'slide'],
  help: 'Like the knob, but you push a handle from left to right. Its middle leg gives a voltage between the two outside legs.',
  size: [12, 6], anchor: [2, 5.5],
  pins: potentiometer.pins.map((p, i) => ({ ...p, at: [2 + i * 4, 5.5], help: p.help.replace('the knob is fully left', 'the handle is on the left').replace('you turn the knob', 'you push the handle') })),
  controls: [{ id: 'turn', name: 'Handle', kind: 'slider', default: .5, min: 0, max: 1, step: .01, unit: '', low: 'Left', high: 'Right' }],
  draw: () => [20, 60, 100].map(x => lead(`M${x} 36V55`)).join('') + rect(3, 8, 114, 30, 3, METAL[0], INK) + rect(5, 33.4, 110, 3.2, 1.2, METAL[2]) + rect(6, 9.8, 108, 1.6, .8, METAL[1]) + rect(16, 20, 88, 6, 3, PLASTIC[2], INK, 1.2) +
    group('p-knob', rect(15, 11, 16, 24, 2.4, NAVY[0], INK) + rect(16.6, 30.6, 12.8, 2.8, 1, NAVY[2]) + rect(21.6, 13, 2.8, 20, 1.2, CREAM), 'transform="translate(37 0)"') + scorch(60, 23, .9),
  live(g, s) { set(g, 'p-knob', 'transform', `translate(${Math.round(Math.min(1, Math.max(0, num(s.turn, .5))) * SLIDE * 10) / 10} 0)`); showBroken(g, s) },
  grab: [],
}

const EIGHT = [1, 2, 3, 4, 5, 6, 7, 8]
export const dip: PartDef = {
  type: 'dip', name: 'Eight small switches (DIP)', group: 'Inputs', words: ['dip', 'switches', 'settings', 'binary', 'on off', 'code', 'address'],
  help: 'Eight tiny switches in one part. Each one joins the two legs above and below it. It is good for settings and secret numbers.',
  size: [9, 5], anchor: [1, 4], mount: 'legs',
  pins: [...EIGHT.map((n): PinDef => ({ id: `${n}a`, name: `Switch ${n}, lower leg`, help: `Joined to the upper leg of switch ${n} while that switch is on.`, at: [n, 4], role: 'passive' })), ...EIGHT.map((n): PinDef => ({ id: `${n}b`, name: `Switch ${n}, upper leg`, help: `Joined to the lower leg of switch ${n} while that switch is on.`, at: [n, 1], role: 'passive' }))],
  props: [], controls: EIGHT.map(n => ({ id: `s${n}`, name: `Switch ${n}`, kind: 'switch', default: false, on: 'On', off: 'Off' })), stateKeys: [...EIGHT.map(n => `s${n}`), 'broken'],
  draw: () => EIGHT.map(n => lead(`M${n * 10} 14V10`) + lead(`M${n * 10} 36V40`)).join('') + rect(3, 12, 84, 26, 2, BLUE[0], INK) + rect(4.5, 33.4, 81, 3.2, 1.2, BLUE[2]) + EIGHT.map(n => rect(n * 10 - 3, 16, 6, 12, 1, INK) + group(`p-${n}`, rect(n * 10 - 2.4, 22, 4.8, 5.4, .8, CREAM), 'transform="translate(0 0)"') + text(n * 10, 34.4, n, { size: 6 })).join('') + scorch(45, 25, .8),
  live(g, s) { for (const n of EIGHT) set(g, `p-${n}`, 'transform', `translate(0 ${s[`s${n}`] ? -5.4 : 0})`); showBroken(g, s) },
  grab: EIGHT.map(n => ({ control: `s${n}`, at: [n, 2.2], r: .5 })),
}

const TEN = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], LENS: Record<string, Tones> = { red: RED, green: LEAF, yellow: YELLOW, blue: BLUE }

/** Middle of the first dot of the first letter */
export const LCD20_AT = [78, 53] as const
const WIDE = 20 * LETTER.x, HIGH = 4 * LETTER.y
/** The letters on this screen: x, y, width, height */
export const LCD20 = [...LCD20_AT, WIDE, HIGH] as const
export const fourLines = (s: { text?: unknown; glyphs?: unknown }) => lcdText(s, LCD20_AT, 20, 4)
const cells = Array.from({ length: 80 }, (_, i) => `M${(LCD20_AT[0] - 1.6 + i % 20 * LETTER.x).toFixed(1)} ${(LCD20_AT[1] - 1.8 + Math.floor(i / 20) * LETTER.y).toFixed(1)}h${DOT.x * 5 + 1}v${DOT.y * 8}h-${DOT.x * 5 + 1}z`).join('')
export const lcd2004: PartDef = {
  ...lcd1602, type: 'lcd2004', name: 'I2C screen (4 lines)', words: ['lcd', 'display', 'text', 'letters', 'words', '2004', '20x4', 'i2c', 'screen'],
  help: 'Shows four lines of 20 letters. It needs only two wires for its data, because of the small chip on its back.', size: [37, 19],
  draw: () => pcb(18, 4, 340, 182, 5, GREEN) + [[27, 13], [349, 13], [27, 177], [349, 177]].map(([x, y]) => mountHole(x, y, 4)).join('') + headerSide(['GND', 'VCC', 'SDA', 'SCL'], 10, 22, 50) +
    rect(58, 20, WIDE + 38, HIGH + 52, 4, PLASTIC[0], INK) + rect(61, 23, WIDE + 32, 2.2, 1.1, PLASTIC[1]) + rect(67, 41, WIDE + 20, HIGH + 10, 3, BLUE[2], INK) + group('p-light', rect(67, 41, WIDE + 20, HIGH + 10, 3, BLUE[0], INK), 'opacity="0"') + `<path d="${cells}" fill="${INK}" fill-opacity=".12"/>` +
    `<path class="p-text" d="" fill="none" stroke="${CREAM}" stroke-width="${DOT.size}" stroke-linecap="square" opacity=".3"/>` + scorch(200, 95, 1.8),
  live(g, s) { const lit = s.light && !s.broken; show(g, 'p-light', lit ? 1 : 0); set(g, 'p-text', 'd', s.broken ? '' : fourLines(s)); show(g, 'p-text', lit ? 1 : .3); showBroken(g, s) },
}

/** Middle of each of the 16 lights, clockwise from the top. The 3D model has them in the same places. */
export const RING = Array.from({ length: 16 }, (_, i) => { const a = i * Math.PI / 8; return [Math.round((140 + 62 * Math.sin(a)) * 10) / 10, Math.round((90 - 62 * Math.cos(a)) * 10) / 10] as const })
export const neoring: PartDef = {
  type: 'neoring', name: 'Colour light ring (16)', group: 'Lights', words: [...neopixel.words.filter(w => w !== 'strip'), 'ring', 'circle', 'clock'],
  help: 'Sixteen lights in a circle, on one data wire. Each one can have its own colour. The first light is at the top.',
  size: [22, 18], anchor: [0, 0], mount: 'base',
  pins: [...neopixel.pins.slice(0, 3).map((p, i) => ({ ...p, at: [1, 7 + i] as [number, number] })), { ...neopixel.pins.find(p => p.id === 'DOUT')!, help: 'Passes on the colours that this ring does not need. Connect it to DIN of the next ring or stick.', at: [1, 10] }],
  props: [], controls: [], stateKeys: ['rgb', 'broken'],
  draw: () => pcb(18, 58, 54, 56, 4, NAVY) + path('M140 9A81 81 0 0 1 140 171A81 81 0 0 1 140 9zM140 47A43 43 0 0 0 140 133A43 43 0 0 0 140 47z', NAVY[0], INK) + headerSide(['GND', 'DIN', '5V', 'DOUT'], 10, 22, 70) +
    RING.map(([x, y], i) => rect(x - 7, y - 7, 14, 14, 1.6, FROST[0], INK, 1.2) + circ(x, y, 5, FROST[2]) + group(`p-${i}`, rings(x, y, 17, 'currentColor', .1) + `<circle cx="${x}" cy="${y}" r="5.6" fill="currentColor"/>`, 'opacity="0" color="#000000" pointer-events="none"')).join('') + path('M136 11l9 4l-9 4z', COPPER[1]) + scorch(140, 28, 1.3),
  live(g, s) {
    RING.forEach((_, i) => {
      const c = pixel(s, i), top = Math.max(...c); if (top > 0) set(g, `p-${i}`, 'color', '#' + c.map(v => Math.round(Math.sqrt(v / top) * 255).toString(16).padStart(2, '0')).join(''))
      show(g, `p-${i}`, s.broken || !top ? 0 : .3 + .7 * Math.sqrt(top))
    }); showBroken(g, s)
  },
}
