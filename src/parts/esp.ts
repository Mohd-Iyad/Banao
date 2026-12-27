import type { EspBoard } from '../compiler/boards'
import { SPECS } from '../sim/board/specs'
import { espLayout, espPins } from './esp-layout'
import type { PartDef, PinDef, PinRole } from './def'
import { banaoLogo } from './logo'
import { CREAM, INK, METAL, NAVY, PLASTIC, YELLOW } from './palette'
import { circ, lamp, mountHole, path, rect, scorch, text } from './svg'
import { seen, set, show, showBroken } from './live'
import { pixel } from './more-lights'

type Info = [name: string, help: string, role: PinRole]
const VIN: Info = ['VIN', 'Gives nearly 5 volts from the USB cable. A battery (+) can go in here too: 5 volts is best, 9 is the most.', 'power']
const V3: Info = ['3V3', 'Gives 3.3 volts of power to your circuit. The pins of this board work at 3.3 volts too.', 'power']
const EN = 'Joining this to GND restarts your program, like the button on the board.'
const WIFI = ' It cannot measure while Wi-Fi is on.'

const ESP32: Record<string, Info> = {
  VIN, '3V3': V3, EN: ['EN', EN, 'signal'],
  '1': ['Pin 1', 'It sends messages to the computer (TX0 on a real board), so use another pin if you can.', 'digital'],
  '3': ['Pin 3', 'It receives messages from the computer (RX0 on a real board), so use another pin if you can.', 'digital'],
  '2': ['Pin 2', 'Can switch things on and off, or read them. The small blue light on the board follows this pin.', 'digital'],
  '5': ['Pin 5', 'Can switch things on and off, dim them, or read them.', 'digital'],
  '12': ['Pin 12', 'Can switch, dim or read. If something holds it at 3.3 volts during the start, the board does not start.', 'digital'],
  '16': ['Pin 16', 'Can switch things on and off, dim them, or read them. A real board may call it RX2.', 'digital'],
  '17': ['Pin 17', 'Can switch things on and off, dim them, or read them. A real board may call it TX2.', 'digital'],
  '21': ['Pin 21', 'Can switch, dim or read. It is also SDA: the data wire for screens.', 'digital'],
  '22': ['Pin 22', 'Can switch, dim or read. It is also SCL: the clock wire for screens.', 'digital'],
  '25': ['Pin 25', `Can switch, dim, read or measure. It can also give any voltage, with dacWrite.${WIFI}`, 'digital'],
  '26': ['Pin 26', `Can switch, dim, read or measure. It can also give any voltage, with dacWrite.${WIFI}`, 'digital'],
}
const listen = (real?: string): string => `Can only listen: it measures 0 to 3.3 volts as a number from 0 to 4095.${real ? ` A real board may call it ${real}.` : ''}`
for (const [id, real] of [['34'], ['35'], ['36', 'VP'], ['39', 'VN']]) ESP32[id] = [`Pin ${id}`, listen(real), 'analog']
for (const id of ['32', '33']) ESP32[id] = [`Pin ${id}`, 'Measures 0 to 3.3 volts as a number from 0 to 4095. It can also switch, dim or read.', 'analog']
for (const id of ['4', '13', '14', '15', '27']) ESP32[id] = [`Pin ${id}`, `Can switch things on and off, dim them, read them, or measure a voltage.${WIFI}`, 'digital']
for (const id of ['18', '19', '23']) ESP32[id] = [`Pin ${id}`, 'Can switch things on and off, dim them, or read them.', 'digital']

const FLASH = 'Used inside the board for its memory. Do not connect anything here, or the board stops.'
const ESP8266: Record<string, Info> = {
  VIN, '3V3': V3, EN: ['EN', EN, 'signal'], RST: ['RST', EN, 'signal'],
  A0: ['Pin A0', 'The only pin that measures. It turns 0 to 3.3 volts into a number from 0 to 1023.', 'analog'],
  D0: ['Pin D0', 'Can switch things on and off, dim them, or read them. It has no pull-up inside.', 'digital'],
  D1: ['Pin D1', 'Can switch, dim or read. It is also SCL: the clock wire for screens.', 'digital'],
  D2: ['Pin D2', 'Can switch, dim or read. It is also SDA: the data wire for screens.', 'digital'],
  D3: ['Pin D3', 'Can switch, dim or read. If something holds it at 0 volts during the start, the board does not start.', 'digital'],
  D4: ['Pin D4', 'Can switch, dim or read. The small blue light follows it, but the other way round: LOW is on.', 'digital'],
  D8: ['Pin D8', 'Can switch, dim or read. If something holds it at 3.3 volts during the start, the board does not start.', 'digital'],
  RX: ['Pin RX', 'It receives messages from the computer, so use another pin if you can.', 'digital'],
  TX: ['Pin TX', 'It sends messages to the computer, so use another pin if you can.', 'digital'],
  'RSV.1': ['RSV 1', 'Does nothing. Leave it empty.', 'signal'], 'RSV.2': ['RSV 2', 'Does nothing. Leave it empty.', 'signal'],
}
for (const id of ['D5', 'D6', 'D7']) ESP8266[id] = [`Pin ${id}`, 'Can switch things on and off, dim them, or read them.', 'digital']
for (const id of ['CLK', 'CMD', 'SD0', 'SD1', 'SD2', 'SD3']) ESP8266[id] = [id, FLASH, 'signal']

// The newer boards. Their light takes a colour, and any pin can be SDA or SCL: 8 and 9 are the usual ones.
const RGB = 'The small light on the board listens to this pin. It can have any colour: rgbLedWrite(RGB_BUILTIN, 30, 0, 0) makes it red.'
const USB_PIN = 'Can switch, dim or read. On a real board it is also a wire of the second USB socket, so use another pin if you can.'
const newer = (pins: string[], measures: (n: number) => string, special: Record<string, Info>): Record<string, Info> => ({
  VIN: ['VIN', 'Gives nearly 5 volts from the USB cable. A real board calls it 5V. Give it 5 volts at most from outside.', 'power'], '3V3': V3, RST: ['RST', EN, 'signal'],
  ...Object.fromEntries(pins.map((id): [string, Info] => [id, [`Pin ${id}`, measures(+id) || 'Can switch things on and off, dim them, or read them.', measures(+id) && !measures(+id).includes(WIFI) ? 'analog' : 'digital']])), ...special,
})
const MEASURES = 'Can measure a voltage as a number from 0 to 4095, switch, dim or read.'
const ESP32S3 = newer(SPECS.esp32s3.pins, n => n < 1 || n > 20 ? '' : n > 10 ? MEASURES + WIFI : MEASURES, {
  '0': ['Pin 0', 'Can switch, dim or read. If something holds it at 0 volts during the start, the board does not start.', 'digital'],
  '45': ['Pin 45', 'Can switch, dim or read. If something holds it at 3.3 volts during the start, the board does not start.', 'digital'],
  '46': ['Pin 46', 'Can switch, dim or read. A real board also looks at it during the start, so use another pin if you can.', 'digital'],
  '8': ['Pin 8', `${MEASURES} It is also SDA: the data wire for screens.`, 'analog'], '9': ['Pin 9', `${MEASURES} It is also SCL: the clock wire for screens.`, 'analog'],
  '19': ['Pin 19', USB_PIN, 'digital'], '20': ['Pin 20', USB_PIN, 'digital'], '48': ['Pin 48', RGB, 'digital'],
  '43': ['Pin 43', 'It sends messages to the computer (TX on a real board), so use another pin if you can.', 'digital'], '44': ['Pin 44', 'It receives messages from the computer (RX on a real board), so use another pin if you can.', 'digital'],
  ...Object.fromEntries(['35', '36', '37'].map((id): [string, Info] => [id, [`Pin ${id}`, 'Can switch, dim or read. Real boards with 8 MB of extra memory use it themselves.', 'digital']])),
})
const ESP32C3 = newer(SPECS.esp32c3.pins, n => n < 5 ? MEASURES : '', {
  '8': ['Pin 8', `${RGB} It is also SDA: the data wire for screens.`, 'digital'], '9': ['Pin 9', 'Can switch, dim or read. It is also SCL: the clock wire for screens. If something holds it at 0 volts during the start, the board does not start.', 'digital'],
  '18': ['Pin 18', USB_PIN, 'digital'], '19': ['Pin 19', USB_PIN, 'digital'],
  '20': ['Pin 20', 'It receives messages from the computer (RX on a real board), so use another pin if you can.', 'digital'], '21': ['Pin 21', 'It sends messages to the computer (TX on a real board), so use another pin if you can.', 'digital'],
})

const plain = (id: string) => id.replace(/\.\d+$/, '')
const pins = (type: EspBoard, info: Record<string, Info>): PinDef[] => Object.entries(espPins(type)).map(([id, [x, y]]) => {
  const at: PinDef['at'] = [x / 10, y / 10], [name, help, role] = info[id] ?? info[plain(id)] ?? ['GND', 'Ground (-): electricity comes back here. All GND pins are joined.', 'ground']
  return { id, name, help, at, role }
})

/** The colour alone. How bright it is shows in how strong the light is drawn. */
const tone = (c: number[]) => { const top = Math.max(...c); return `rgb(${c.map(v => Math.round(top ? 60 + 195 * Math.sqrt(v / top) : 255)).join(' ')})` }
function draw(type: EspBoard, name: string) {
  const { board: b, usb, regulator: r, usbChip: c, lights: l, can, antenna: a, logo, buttons, mountHoles } = espLayout(type), at = espPins(type)
  return rect(b.x, b.y, b.w, b.h, b.r, NAVY[0], INK) + path(`M${b.x + 2} 113v.6a4 4 0 0 0 4 4h${b.w - 12}a4 4 0 0 0 4 -4v-.6z`, NAVY[2]) + mountHoles.map(([x, y]) => mountHole(x, y, 4)).join('') +
    rect(usb.x + .75, usb.y, usb.w, usb.h, 2.5, METAL[0], INK) + rect(2.4, usb.y + 18.4, 20.6, 4, 1, METAL[2]) + rect(4, usb.y + 2.4, 17, 2.4, 1.2, METAL[1]) +
    buttons.map(({ x, y, w, h }) => rect(x, y, w, h, 1.6, METAL[0], INK, 1.1) + circ(x + w / 2, y + h / 2, 3.2, PLASTIC[0], INK, 1)).join('') +
    rect(r.x + 3, r.y - 3, 12, 18, 1, METAL[0], INK, .8) + rect(r.x, r.y, r.w, r.h, 1.4, PLASTIC[0], INK, 1.1) + rect(r.x + 1.4, r.y + 1.4, r.w - 2.8, 1.8, .8, PLASTIC[1]) +
    rect(c.x - 2, c.y + 2.5, c.w + 4, 15, .8, METAL[0], INK, .8) + rect(c.x, c.y, c.w, c.h, 1.4, PLASTIC[0], INK, 1.1) + rect(c.x + 1.4, c.y + 1.4, c.w - 2.8, 1.8, .8, PLASTIC[1]) + circ(c.x + 4, c.y + c.h - 4, 1.1, METAL[2]) +
    lamp('p-ON', l.ON.x, l.ON.y, l.ON.w, l.ON.h, '#7FA08F', '#A8F5C4', '#5BE38F') + lamp('p-L', l.L.x, l.L.y, l.L.w, l.L.h, ...(SPECS[type].rgb ? ['#D9D5C6', 'currentColor', '#FFFFFF'] : ['#7D9CDB', '#C9DBFF', '#4F8DFF']) as [string, string, string]) +
    text(92, 47.4, 'ON', { anchor: 'start', size: 7.5 }) + text(92, 58.4, SPECS[type].light, { anchor: 'start', size: 7.5 }) + banaoLogo(logo.x, logo.y, 8.6, CREAM) +
    // The radio: a metal box over the chip, and its antenna printed on the board
    rect(a.x, a.y, a.w - .75, a.h, 0, PLASTIC[2]) + path(`M${a.x + 7} ${a.y + 46}v-38h8v30h8v-30h8v30h8v-30`, null, YELLOW[2], 2.4) +
    rect(can.x, can.y, can.w, can.h, 2.5, METAL[0], INK) + rect(can.x + 1.6, can.y + can.h - 5, can.w - 3.2, 3.6, 1.4, METAL[2]) + rect(can.x + 2.4, can.y + 2, can.w - 4.8, 1.7, .8, METAL[1]) +
    text(can.x + can.w / 2, 60, name, { size: name.length > 7 ? 8.6 : name.length > 5 ? 9.4 : 12, weight: 700, fill: INK }) + text(can.x + can.w / 2, 71, 'Wi-Fi', { size: 8.5, fill: INK }) +
    Object.entries(at).map(([id, [x, y]]) => rect(x - 4, y - 4, 8, 8, 1, PLASTIC[0], INK, .9) + rect(x - 1.7, y - 1.7, 3.4, 3.4, .5, YELLOW[0]) +
      (y < 60 ? text(x + 2.7, 17.6, plain(id), { anchor: 'end', up: true }) : text(x + 2.7, 102.4, plain(id), { anchor: 'start', up: true }))).join('') + scorch(150, 60, 1.3)
}

const board = (type: EspBoard, name: string, short: string, words: string[], help: string, info: Record<string, Info>, joined: string[][]): PartDef => ({
  type, name, group: 'Boards', words: ['wifi', 'wi-fi', 'iot', 'internet', 'microcontroller', 'board', 'brain', ...words], help,
  size: [espLayout(type).size[0] / 10, 12], anchor: [0, 0], mount: 'base', pins: pins(type, info), joined,
  props: [], controls: [], stateKeys: ['on', 'L', ...SPECS[type].rgb ? ['rgb'] : [], 'broken'], draw: () => draw(type, short),
  live(g, s) { show(g, 'p-ON', seen(s.on)); show(g, 'p-L', seen(s.L)); if (SPECS[type].rgb) set(g, 'p-L', 'color', tone(pixel(s, 0))); showBroken(g, s) },
})
export const esp32 = board('esp32', 'ESP32 dev board', 'ESP32', ['esp', 'devkit', 'esp-32', 'bluetooth', 'wroom'],
  'A fast brain with Wi-Fi for internet projects. Its pins work at 3.3 V, and Banao runs it slower than a real one.', ESP32, [['GND.1', 'GND.2']])
export const esp8266 = board('esp8266', 'ESP8266 dev board', 'ESP8266', ['esp', 'nodemcu', 'esp-8266', 'esp12', 'devkit'],
  'A small, cheap brain with Wi-Fi. Its pins work at 3.3 V, and Banao runs it slower than a real one.', ESP8266, [['GND.1', 'GND.2', 'GND.3', 'GND.4'], ['3V3', '3V3.2', '3V3.3']])
export const esp32s3 = board('esp32s3', 'ESP32-S3 dev board', 'ESP32-S3', ['esp', 'devkit', 's3', 'esp32-s3', 'esp32s3', 'bluetooth', 'wroom'],
  'A newer and faster ESP32 with many pins. Its pins work at 3.3 V, and Banao runs it slower than a real one.', ESP32S3, [['GND.1', 'GND.2', 'GND.3', 'GND.4'], ['3V3', '3V3.2']])
export const esp32c3 = board('esp32c3', 'ESP32-C3 dev board', 'ESP32-C3', ['esp', 'devkit', 'c3', 'esp32-c3', 'esp32c3', 'risc-v', 'mini'],
  'A newer, small and cheap ESP32 with Wi-Fi. Its pins work at 3.3 V, and Banao runs it slower than a real one.', ESP32C3, [Array.from({ length: 10 }, (_, i) => `GND.${i + 1}`), ['3V3', '3V3.2'], ['VIN', 'VIN.2']])
