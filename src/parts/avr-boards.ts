// The Nano-compatible and the Mega-compatible board
import type { PartDef, PinDef } from './def'
import { MEGA, MEGA_PINS, NANO, NANO_PINS } from './avr-layout'
import type { Pt } from '../model/types'
import { banaoLogo } from './logo'
import { BOARD, BOARD_EDGE, CREAM, INK, METAL, PLASTIC, RED } from './palette'
import { chipResistor, circ, lamp, mountHole, path, pcb, rect, scorch, text } from './svg'
import { leftSide, lights, liveBoard, progHeader, row, special } from './uno'

type Kind = 'nano' | 'mega'
const extra: Record<Kind, Record<string, string>> = {
  nano: {},
  mega: {
    '14': 'Also TX3: sends messages from Serial3.', '15': 'Also RX3: receives messages for Serial3.', '16': 'Also TX2: sends messages from Serial2.', '17': 'Also RX2: receives messages for Serial2.',
    '18': 'Also TX1: sends messages from Serial1.', '19': 'Also RX1: receives messages for Serial1.', '20': 'Also SDA: talks to screens and sensors with two wires.', '21': 'Also SCL: keeps time for screens and sensors with two wires.',
    '50': 'Also MISO: brings data in from SD cards and card readers.', '51': 'Also MOSI: sends data to SD cards and card readers.', '52': 'Also SCK: keeps time for SD cards and card readers.', '53': 'Also SS: chooses the SD card or card reader to talk to.',
  },
}
const pinOf = (kind: Kind, places: Record<string, Pt>, pwm: string[]) => (id: string): PinDef => {
  const at: Pt = [places[id][0] / 10, places[id][1] / 10], s = special[id.replace(/\.\d$/, '')]
  if (s) return { id, name: s[0], help: s[1], at, role: s[2] }
  if (id.startsWith('GND')) return { id, name: 'GND', help: 'Ground (-): electricity comes back here. All GND pins are joined.', at, role: 'ground' }
  if (kind === 'nano' && (id === 'A6' || id === 'A7')) return { id, name: `Pin ${id}`, help: 'Can only measure: use it with analogRead. It cannot switch things on and off.', at, role: 'analog' }
  if (id.startsWith('A')) return { id, name: `Pin ${id}`, help: kind === 'nano' && /[45]/.test(id) ? `Analog pin: measures 0 to 5 volts. Also ${id === 'A4' ? 'SDA' : 'SCL'}, for screens and sensors with two wires.` : 'Analog pin: measures any voltage from 0 to 5 volts, as a number from 0 to 1023.', at, role: 'analog' }
  const plain = id === '0' ? 'Can read or switch things, but it also receives messages from the computer, so use another pin if you can.'
    : id === '1' ? 'Can read or switch things, but it also sends messages to the computer, so use another pin if you can.'
    : id === '13' ? 'Can switch things on and off, or read them. The small light L on the board follows this pin.'
    : pwm.includes(id) ? 'Can switch things on and off, or read them. The ~ means it can also dim a light with analogWrite.' : 'Can switch things on and off, or read if they are on or off.'
  return { id, name: `Pin ${id}`, help: extra[kind][id] ?? plain, at, role: 'digital' }
}
const wave = (x: number, y: number) => path(`M${x - 3} ${y}q1.5 -2.6 3 -.9t3 -.9`, null, CREAM, 1.1)

// ---------------------------------------------------------------- Nano
const SHORT: Record<string, string> = { AREF: 'REF', RESET: 'RST' }
function nanoLabel(id: string) {
  const [x, y] = NANO_PINS[id], bare = id.replace(/\.\d$/, ''), s = SHORT[bare] ?? bare
  if (y > 40) return text(x + 2.6, 63.4, s, { anchor: 'start', up: true, size: 7.2 })
  return /^\d+$/.test(id) ? text(x, 22.8, s, { size: 7.4 }) + (NANO.pwm.includes(id) ? wave(x, 26.6) : '') : text(x + 2.6, 16.6, s, { anchor: 'end', up: true, size: 7.2 })
}
function drawNano() {
  const { board: b, usb, reset, mainChip: mc, lights: l, logo } = NANO, side = [0, 1, 2, 3, 4].map(i => mc.x + 2.2 + i * 3.4)
  return pcb(b.x, b.y, b.w, b.h, b.r, BOARD) + NANO.mountHoles.map(([x, y]) => mountHole(x, y, 2.4)).join('') +
    rect(usb.x + .75, usb.y, usb.w, usb.h, 3, METAL[0], INK) + rect(2.4, usb.y + 2.4, 20.4, 2.4, 1.2, METAL[1]) + rect(2.4, usb.y + 22, 20.4, 4.4, 1.4, METAL[2]) + path('M7 35.5h9M7 43h9', null, METAL[2], 2) +
    side.map((x, i) => rect(x, mc.y - 2, 2, mc.h + 4, .4, METAL[0], INK, .5) + rect(mc.x - 2, mc.y + 2.2 + i * 3.4, mc.w + 4, 2, .4, METAL[0], INK, .5)).join('') +
    rect(mc.x, mc.y, mc.w, mc.h, 1.5, PLASTIC[0], INK, 1.2) + rect(mc.x + 1.5, mc.y + 1.5, mc.w - 3, 1.8, .9, PLASTIC[1]) + circ(mc.x + 4, mc.y + mc.h - 4, 1.2, METAL[2]) +
    rect(reset.x, reset.y, reset.w, reset.h, 2, METAL[0], INK, 1.1) + circ(reset.x + 7.5, reset.y + 7.5, 4.4, RED[0], INK, 1.1) + path(`M${reset.x + 5} ${reset.y + 6.6}a2.8 2.8 0 0 1 2.4 -1.7`, null, RED[1], 1.2) +
    banaoLogo(logo.x, logo.y, 10, CREAM) + text(NANO.words[0], NANO.words[1], 'Nano-compatible', { anchor: 'start', size: 6.2 }) +
    lamp('p-ON', l.ON.x, l.ON.y, 7, 4, '#7FA08F', '#A8F5C4', '#5BE38F') + (['L', 'TX', 'RX'] as const).map(n => lamp('p-' + n, l[n].x, l[n].y, 7, 4, '#C9A25A', '#FFE28A', '#FFC53D')).join('') +
    (['ON', 'L', 'TX', 'RX'] as const).map(n => text(l[n].x + 9.5, l[n].y + 4, n, { anchor: 'start', size: 5.4 })).join('') +
    Object.values(NANO_PINS).map(([x, y]) => circ(x, y, 3.9, METAL[0], INK, 1) + rect(x - 1.5, y - 1.5, 3, 3, .5, METAL[2])).join('') +
    Object.keys(NANO_PINS).map(nanoLabel).join('') + scorch(100, 40, 1.1)
}
export const nano: PartDef = {
  type: 'nano', name: 'Nano-compatible board', group: 'Boards', words: ['arduino', 'microcontroller', 'board', 'small', 'brain', 'nano', 'breadboard'],
  help: 'A small board with the same chip as the Uno. It plugs into the middle of a breadboard.',
  size: [NANO.size[0] / 10, NANO.size[1] / 10], anchor: [2.5, 1], mount: 'legs', pins: NANO.rows.flatMap(r => r.pins).map(pinOf('nano', NANO_PINS, NANO.pwm)),
  joined: [['GND.1', 'GND.2'], ['RESET', 'RESET.2']],
  props: [], controls: [], stateKeys: ['on', 'L', 'TX', 'RX', 'broken'], draw: drawNano, live: liveBoard,
}

// ---------------------------------------------------------------- Mega
function megaLabel(id: string) {
  const [x, y] = MEGA_PINS[id], s = id.replace(/\.\d$/, '')
  if (x >= MEGA.end.at[0]) { const name = (MEGA.pwm.includes(id) ? '~' : '') + s; return x > MEGA.end.at[0] ? text(x + 7, y + 2.7, name, { anchor: 'start' }) : text(x - 7.6, y + 2.7, name, { anchor: 'end' }) }
  if (y > 100) return text(x + 2.7, 191.4, s, { anchor: 'start', up: true })
  if (!/^\d+$/.test(id)) return text(x + 2.7, 18.6, s, { anchor: 'end', up: true })
  return text(x, 25.2, s, { size: 7.8 }) + (MEGA.pwm.includes(id) ? wave(x, 30.4) : '')
}
/** Names of the serial ports and the two-wire bus, under pins 14 to 21 */
const JOBS = ['TX3', 'RX3', 'TX2', 'RX2', 'TX1', 'RX1', 'SDA', 'SCL']
function drawMega() {
  const { board: b, mainChip: mc, end } = MEGA, legs = Array.from({ length: 9 }, (_, i) => 3.4 + i * 4.6), [ex, ey] = end.at, n = end.pins.length / 2
  return rect(b.x, b.y, b.w, b.h, b.r, BOARD_EDGE, INK) + rect(9.6, 2.3, b.w - 3.2, 203.6, 7.6, BOARD[0]) +
    path(`M9.6 196v2.3a7.6 7.6 0 0 0 7.6 7.6h${b.w - 18.4}a7.6 7.6 0 0 0 7.6 -7.6v-2.3a7.6 7.6 0 0 1 -7.6 5h${18.4 - b.w}a7.6 7.6 0 0 1 -7.6 -5z`, BOARD[2]) + MEGA.mountHoles.map(([x, y]) => mountHole(x, y, 5)).join('') + leftSide() +
    legs.map(d => rect(mc.x + d, mc.y - 3, 2.4, mc.h + 6, .5, METAL[0], INK, .6) + rect(mc.x - 3, mc.y + d, mc.w + 6, 2.4, .5, METAL[0], INK, .6)).join('') +
    rect(mc.x, mc.y, mc.w, mc.h, 2.5, PLASTIC[0], INK) + rect(mc.x + 3, mc.y + 2.6, mc.w - 6, 2.2, 1.1, PLASTIC[1]) + circ(mc.x + 7, mc.y + mc.h - 7, 2, METAL[2]) +
    MEGA.smallParts.map(([x, y]) => chipResistor(x, y)).join('') + progHeader() +
    banaoLogo(MEGA.logo.x, MEGA.logo.y, 15.2, CREAM) + text(172, 111.5, 'Mega-compatible', { size: 8.5 }) + lights(MEGA.lights) +
    MEGA.sockets.map(s => row(s.at[0], s.at[1], s.pins.length)).join('') + Array.from({ length: n }, (_, i) => row(ex, ey + i * 10, 2)).join('') +
    rect(ex - 5.6, ey - 5.6, 21.2, n * 10 + 1.2, 1.6, null, INK, 1.2) +
    Object.keys(MEGA_PINS).map(megaLabel).join('') + JOBS.map((s, i) => text(268 + i * 10 + 2.4, 29.6, s, { anchor: 'end', up: true, size: 6.4 })).join('') + scorch(299, 105, 1.5)
}
export const mega: PartDef = {
  type: 'mega', name: 'Mega-compatible board', group: 'Boards', words: ['arduino', 'microcontroller', 'board', 'big', 'brain', 'mega', '2560'],
  help: 'A big board for big projects. It works like the Uno, but it has 54 pins and 16 analog pins.',
  size: [MEGA.size[0] / 10, MEGA.size[1] / 10], anchor: [0, 0], mount: 'base', pins: Object.keys(MEGA_PINS).map(pinOf('mega', MEGA_PINS, MEGA.pwm)),
  joined: [['GND.1', 'GND.2', 'GND.3', 'GND.4', 'GND.5'], ['5V', '5V.2', '5V.3', 'IOREF']],
  props: [], controls: [], stateKeys: ['on', 'L', 'TX', 'RX', 'broken'], draw: drawMega, live: liveBoard,
}
