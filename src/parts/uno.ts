import type { PartDef, PinDef, PinRole } from './def'
import { UNO, UNO_PINS } from './uno-layout'
import { banaoLogo } from './logo'
import { BOARD, BOARD_EDGE, CREAM, INK, METAL, PLASTIC, RED, SOCKET, SOCKET_RIM, YELLOW } from './palette'
import { chipResistor, circ, lamp, mountHole, path, rect, scorch, text } from './svg'
import { seen, show, showBroken } from './live'

export const special: Record<string, [name: string, help: string, role: PinRole]> = {
  '5V': ['5V', 'Gives 5 volts of power to your circuit.', 'power'],
  '3V3': ['3.3V', 'Gives 3.3 volts, for parts that need less than 5 volts.', 'power'],
  VIN: ['VIN', 'Power in: a 7 to 12 volt battery (+) can run the board from here.', 'power'],
  IOREF: ['IOREF', 'Tells add-on boards that this board works at 5 volts. You will not need it.', 'power'],
  AREF: ['AREF', 'Sets the highest voltage for analog pins. Leave it empty.', 'signal'],
  RESET: ['RESET', 'Joining this to GND restarts your program, like the Reset button.', 'signal'],
}
const extra: Record<string, string> = {
  '0': 'Can read or switch things, but it also receives messages from the computer, so use another pin if you can.',
  '1': 'Can read or switch things, but it also sends messages to the computer, so use another pin if you can.',
  '13': 'Can switch things on and off, or read them. The small light L on the board follows this pin.',
}
const pin = (id: string): PinDef => {
  const at: PinDef['at'] = [UNO_PINS[id][0] / 10, UNO_PINS[id][1] / 10], s = special[id]
  if (s) return { id, name: s[0], help: s[1], at, role: s[2] }
  if (id.startsWith('GND')) return { id, name: 'GND', help: 'Ground (-): electricity comes back here. All GND pins are joined.', at, role: 'ground' }
  if (id.startsWith('A')) return { id, name: `Pin ${id}`, help: 'Analog pin: measures any voltage from 0 to 5 volts, as a number from 0 to 1023.', at, role: 'analog' }
  const help = extra[id] ?? (UNO.pwm.includes(id) ? 'Can switch things on and off, or read them. The ~ means it can also dim a light with analogWrite.' : 'Can switch things on and off, or read if they are on or off.')
  return { id, name: `Pin ${id}`, help, at, role: 'digital' }
}

export const row = (x0: number, y: number, n: number) => rect(x0 - 5.6, y - 5.6, n * 10 + 1.2, 11.2, 1.6, PLASTIC[0], INK, 1.2) +
  Array.from({ length: n }, (_, i) => rect(x0 + i * 10 - 2.9, y - 2.9, 5.8, 5.8, 1, SOCKET_RIM) + rect(x0 + i * 10 - 1.8, y - 1.8, 3.6, 3.6, .5, SOCKET)).join('')
const label = (id: string) => {
  const [x, y] = UNO_PINS[id], s = id.replace(/\.\d$/, '')
  if (y > 100) return text(x + 2.7, 191.4, s, { anchor: 'start', up: true })
  if (!/^\d+$/.test(id)) return text(x + 2.7, 18.6, s, { anchor: 'end', up: true })
  return text(x, 25.2, s, { size: 7.8 }) + (UNO.pwm.includes(id) ? path(`M${x - 3} 30.4q1.5 -2.6 3 -.9t3 -.9`, null, CREAM, 1.1) : '')
}
/** USB and power sockets, Reset button, regulator, USB chip and crystal: the same on the Mega */
export function leftSide() {
  const { usb, power, reset, regulator: reg, usbChip: uc, crystal: cr } = UNO
  return rect(usb.x + .75, usb.y, usb.w, usb.h, 3, METAL[0], INK) + rect(2, 70, 55.5, 8.8, 2, METAL[2]) + rect(4, 38.4, 51, 3.2, 1.6, METAL[1]) +
    path('M12 50h22M12 62h22', null, METAL[2], 2.4) + rect(47, 47, 4.5, 18, 1.5, METAL[2]) +
    rect(power.x + .75, power.y, power.w, power.h, 3, PLASTIC[0], INK) + rect(2, 171, 47.5, 7.8, 2, PLASTIC[2]) + rect(4, 144.4, 43.5, 3, 1.5, PLASTIC[1]) + rect(35, 143, 2, 36, 0, PLASTIC[2]) +
    // Reset button
    rect(reset.x, reset.y, reset.w, reset.h, 2.5, METAL[0], INK, 1.2) + rect(17.4, 24, 16.2, 2.8, 1, METAL[2]) + circ(25.5, 17.6, 5.4, RED[0], INK, 1.2) +
    path('M22.6 16.2a3.4 3.4 0 0 1 3 -2', null, RED[1], 1.4) + text(38, 21, 'Reset', { anchor: 'start' }) +
    // Voltage regulator and its two capacitors
    rect(reg.x + 2, reg.y, 26, 7, 1, METAL[0], INK, 1) + rect(reg.x, reg.y + 6, reg.w, 17, 2, PLASTIC[0], INK, 1.2) + rect(reg.x + 1.6, reg.y + 7.6, 26.8, 2.2, 1, PLASTIC[1]) +
    [63, 71, 79].map(x => rect(x, 113, 4, 6, .6, METAL[0], INK, .8)).join('') +
    UNO.capacitors.map(([x, y]) => rect(x - 12.5, y - 12.5, 25, 25, 3, PLASTIC[0], INK, 1.2) + circ(x, y, 10.6, METAL[0], INK, 1) +
      path(`M${x - 9.2} ${y + 4.6}a10.3 10.3 0 0 0 18.4 0z`, PLASTIC[1]) + path(`M${x - 6.4} ${y - 4}a7.6 7.6 0 0 1 5.4 -3.6`, null, METAL[1], 1.8)).join('') +
    // USB chip and crystal
    rect(uc.x - 2, uc.y, 24, 24, 1, METAL[0], INK, .8) + rect(uc.x + .5, uc.y - 2.5, 19, 29, 1, METAL[0], INK, .8) + rect(uc.x + .5, uc.y, uc.w, uc.h, 1.5, PLASTIC[0], INK, 1.2) +
    rect(77, 47.6, 16, 2.2, 1, PLASTIC[1]) + circ(79.5, 66, 1.2, METAL[2]) +
    rect(cr.x, cr.y, cr.w, cr.h, 6.5, METAL[0], INK, 1.2) + path('M104.4 143v-18.4a3.2 3.2 0 0 1 3 -3.2', null, METAL[1], 1.8)
}
export const progHeader = () => { const ph = UNO.progHeader; return rect(ph.x, ph.y, ph.w, ph.h, 2, PLASTIC[0], INK, 1.2) + [0, 1, 2].flatMap(r => [0, 1].map(c => rect(234.4 + c * 10, 83.6 + r * 10, 4, 4, .8, YELLOW[2], INK, .7))).join('') }
export const lights = (l: typeof UNO.lights) =>
    lamp('p-L', l.L.x, l.L.y, 10, 6, '#C9A25A', '#FFE28A', '#FFC53D') + lamp('p-TX', l.TX.x, l.TX.y, 10, 6, '#C9A25A', '#FFE28A', '#FFC53D') +
    lamp('p-RX', l.RX.x, l.RX.y, 10, 6, '#C9A25A', '#FFE28A', '#FFC53D') + lamp('p-ON', l.ON.x, l.ON.y, 10, 6, '#7FA08F', '#A8F5C4', '#5BE38F') +
    text(123, 48.8, 'L', { anchor: 'start', size: 8 }) + text(123, 60.8, 'TX', { anchor: 'start', size: 8 }) + text(123, 72.8, 'RX', { anchor: 'start', size: 8 }) + text(217, 48.8, 'ON', { anchor: 'end', size: 8 })
function drawUno() {
  const { board: b, mainChip: mc, lights: l } = UNO
  return rect(b.x, b.y, b.w, b.h, b.r, BOARD_EDGE, INK) + rect(9.6, 2.3, 258, 203.6, 7.6, BOARD[0]) +
    path('M9.6 196v2.3a7.6 7.6 0 0 0 7.6 7.6h242.8a7.6 7.6 0 0 0 7.6 -7.6v-2.3a7.6 7.6 0 0 1 -7.6 5h-242.8a7.6 7.6 0 0 1 -7.6 -5z', BOARD[2]) +
    UNO.mountHoles.map(([x, y]) => mountHole(x, y, 5)).join('') +
    leftSide() +
    // Main chip
    Array.from({ length: 14 }, (_, i) => rect(mc.x + 5.4 + i * 8.4, mc.y, 3.2, mc.h, .6, METAL[0], INK, .8)).join('') +
    rect(mc.x, mc.y + 4, mc.w, 30, 2.5, PLASTIC[0], INK) + rect(125.4, 146.4, 121.2, 5.4, 1.4, PLASTIC[2]) + rect(133, 125.2, 112, 2.2, 1.1, PLASTIC[1]) +
    path('M124.75 133a5 5 0 0 1 0 10z', PLASTIC[1], INK, 1) + circ(134, 143.6, 1.6, METAL[2]) +
    UNO.smallParts.map(([x, y]) => chipResistor(x, y)).join('') +
    progHeader() +
    banaoLogo(UNO.logo.x, UNO.logo.y, 15.2, CREAM) + text(172, 107.5, 'Uno-compatible', { size: 8.5 }) +
    lights(l) +
    UNO.sockets.map(s => row(s.at[0], s.at[1], s.pins.length)).join('') + Object.keys(UNO_PINS).map(label).join('') + scorch(186, 138, 1.5)
}

export const liveBoard: NonNullable<PartDef['live']> = (g, s) => { show(g, 'p-ON', seen(s.on)); for (const n of ['L', 'TX', 'RX']) show(g, 'p-' + n, seen(s[n])); showBroken(g, s) }

export const uno: PartDef = {
  type: 'uno', name: 'Uno-compatible board', group: 'Boards', words: ['arduino', 'microcontroller', 'board', 'computer', 'brain', 'uno'],
  help: 'The brain of your project. It runs your code, reads its pins and switches them on and off.',
  size: [27, 21], anchor: [0, 0], mount: 'base', pins: Object.keys(UNO_PINS).map(pin),
  joined: [['GND.1', 'GND.2', 'GND.3'], ['5V', 'IOREF']],
  props: [], controls: [], stateKeys: ['on', 'L', 'TX', 'RX', 'broken'],
  draw: drawUno,
  live: liveBoard,
}
